# Módulos de la API

Cada carpeta es un módulo de dominio (monolito modular). Los módulos reflejan la división del
modelo de datos (`docs/modelo-de-datos.md`).

| Módulo           | Qué hace                                                                                | Tablas propias                                                                                                  | Historias                                |
| ---------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `identidad`      | Cuentas, registro, inicio de sesión y recuperación de contraseña                        | usuario, cuenta_google, google_estado_oauth, google_pendiente, recuperacion_contrasena                          | HU-001–004, 006                          |
| `aliados`        | Clínicas, veterinarios independientes, tiendas y fundaciones; veterinarios y sedes      | aliado, veterinario, sede, aliado_especie                                                                       | HU-007, 012–016, 021, 023–024, 078–079   |
| `mascotas`       | Mascotas del tutor y su historial                                                       | mascota, mascota_foto, especie                                                                                  | HU-008–011                               |
| `servicios`      | Servicios, precios, horarios y búsqueda/descubrimiento                                  | servicio, servicio_regla_precio, horario, bloqueo_agenda, tipo_servicio                                         | HU-016, 018–022, 024–028                 |
| `citas`          | Agendamiento y ciclo de vida de la cita                                                 | cita, historial_estado, seleccion_horario                                                                       | HU-029–034                               |
| `resenas`        | Creación/edición propia y consulta pública de reseñas publicadas                        | resena                                                                                                          | HU-061, 062                              |
| `gestion-citas`  | El aliado cierra la cita (finalizada o no asistió) con recomendaciones y aviso al tutor | — (escribe en `citas` y `notificaciones` vía sus servicios)                                                     | HU-032, 033                              |
| `reservas`       | Flujo con que el tutor reserva una cita (fecha y hora, mascota y motivo, confirmar)     | — (escribe en `citas` vía `CitasService`)                                                                       | HU-029, 030, 031                         |
| `recordatorios`  | Worker interno de recordatorios para citas confirmadas                                  | — (consulta `cita`, crea avisos vía `NotificacionesService`)                                                    | HU-053                                   |
| `clinica`        | Registro de consulta, signos, plan clínico, fotos, controles y correcciones             | consulta, consulta_signos_clinicos, consulta_plan_clinico, consulta_media, consulta_control, consulta_anotacion | HU-014, 017, 037–043                     |
| `comercio`       | Productos y pedidos                                                                     | producto, producto_foto, pedido, pedido_item, categoria_producto                                                | HU-044–050                               |
| `adopcion`       | Mascotas en adopción, solicitudes y confirmación de recepción por correo                | mascota_adopcion, mascota_adopcion_media, solicitud_adopcion                                                    | HU-080, 082, 084, 086, 087, 090, 092–095 |
| `admin`          | Moderación, revisión de fundaciones y estado de cuentas del Equipo Veto                 | accion_admin                                                                                                    | HU-065–067, 079                          |
| `reportes`       | Dashboards y reportes de operación, productos e indicadores del piloto                  | v_citas_reporte, v_ventas_productos y tablas de origen                                                          | HU-070–072, 073–075, 077                 |
| `notificaciones` | Notificaciones internas y consulta privada de las propias                               | notificacion                                                                                                    | HU-048, 052, 054 (crea las de HU-032)    |

## Reglas

## Reseñas de aliados (HU-061, HU-062)

El tutor consulta sus citas en `GET /api/citas/mis-citas` y selecciona una cita finalizada desde
la interfaz; la aplicación usa el identificador internamente. `GET /api/resenas/me` lista las
reseñas del tutor para la sección «Mis reseñas». `GET /api/citas/:citaId/resenas/me`,
`POST /api/citas/:citaId/resenas` y `PATCH /api/citas/:citaId/resenas/me` verifican propiedad,
estado y unicidad. Para explorar experiencias, `GET /api/resenas/aliados` lista aliados activos
con perfil público y `GET /api/aliados/:aliadoId/resenas` entrega únicamente reseñas `PUBLICADO`,
nombre de perfil, conteo y promedio a una cifra decimal calculados sobre ese mismo conjunto. Las
reseñas se ordenan de más reciente a más antigua. Una lista vacía
devuelve conteo cero, promedio `null` y `resenas: []`.

1. **Un módulo, sus tablas.** Solo el módulo dueño escribe en sus tablas. Si otro módulo necesita
   algo, llama a un servicio que el dueño exporte; no hace SQL sobre tablas ajenas.
2. **Estructura sugerida dentro de cada módulo:** `*.controller.ts` (HTTP), `*.service.ts`
   (lógica), `*.repository.ts` (SQL), `dto/` (esquemas de `@veto/shared`).
3. **Escrituras a nombre de un usuario** siempre con `DatabaseService.withUser(usuarioId, ...)`,
   para que la base registre quién hizo el cambio.
4. **Validación de entrada** con los esquemas Zod de `@veto/shared`.
5. **Permisos:** cada endpoint debe comprobar rol y pertenencia (por ejemplo, un tutor solo ve sus
   mascotas).

## Recordatorios de citas (HU-053)

El worker revisa al iniciar la API y luego cada 15 minutos. Solo considera citas `AGENDADA` cuyo
inicio esté dentro de las próximas 24 horas y todavía no haya llegado; si falla una inserción,
la próxima revisión vuelve a intentarla mientras la cita siga elegible. No requiere endpoint,
SMTP ni variables de entorno adicionales. Cada aviso revalida el estado, el inicio y la relación
del destinatario con la cita, y usa la clave persistente de HU-052 para evitar duplicados entre
reinicios o instancias.

## Contrato común de la API

- **Fechas y horas: hora de Colombia (UTC-5).** Las respuestas entregan los instantes con el desfase de Colombia
  (`2026-12-07T08:00:00.000-05:00`), no en UTC (`...T13:00:00.000Z`): un interceptor global (`HoraLocalInterceptor`, en
  `main.ts`) convierte las fechas de todas las respuestas, incluidos los cuerpos de error, así que ningún módulo tiene que
  hacerlo. Es el mismo instante escrito de otra manera: **al enviar se acepta cualquiera de las dos formas** (con `-05:00` o
  con `Z`) y se puede devolver tal cual lo que se recibió. Las fechas sin hora (`AAAA-MM-DD`) y las horas del día (`08:00`)
  no cambian. Colombia no tiene horario de verano, así que el desfase es siempre -05:00 (`aHoraLocal` en `@veto/shared`).
- **El horario de atención son horas de Colombia.** Se guarda como hora del día (`08:00`) y la base la interpreta en la zona
  de la sesión; por eso la API abre cada conexión con `timezone=America/Bogota` (`database/sesion.ts`) y no depende de cómo
  esté instalado el servidor (Docker y Supabase usan UTC: sin esto, un horario de 08:00 a 12:00 se ofrecería de 03:00 a
  07:00 en Colombia). Las fechas de las citas siguen guardándose como instantes absolutos. `pnpm db:test` también corre
  en hora de Colombia.
- **Respuestas en camelCase**, sin envoltorio `{ data }`. Las de identidad envuelven al usuario:
  `{ usuario }` (login, `/me`, registro de tutor); el registro de aliado devuelve `{ usuario, aliado }`.
- **Errores de validación (400):** `{ message: 'Revisa los datos ingresados', errores: { campo: mensaje } }`,
  generados por `validar()`. Los demás errores usan las excepciones de Nest (`{ message, error, statusCode }`).
- **Registro:** `POST /api/usuarios` (tutor, HU-001) y `POST /api/aliados` (clínica, veterinario
  independiente o tienda, HU-007) reciben `contrasena` (no `password`). El aliado queda `PENDIENTE`
  hasta que el Equipo Veto lo active, y mientras tanto no puede gestionar sedes, servicios ni
  veterinarios. Un correo ya registrado responde 409.
- **Cuentas:** solo `identidad` escribe en `usuario`; los demás módulos crean cuentas con
  `IdentidadService.insertUser(client, ...)` dentro de su propia transacción.
- **Correos (HU-004, HU-051 y HU-095):** configura `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
  `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM` en `.env`. La web
  solicita un código con `POST /api/identidad/recuperacion/solicitar` `{ correo }`, lo verifica con
  `POST /api/identidad/recuperacion/verificar` `{ correo, codigo }` y cambia la contraseña mediante
  `POST /api/identidad/recuperacion/restablecer` `{ contrasena }`. Al verificar, la API entrega el
  token temporal en una cookie `HttpOnly`, no legible por JavaScript. Los códigos vencen en diez
  minutos, admiten cinco intentos y solo se puede pedir uno cada sesenta segundos. La respuesta a la
  solicitud no revela si el correo tiene una cuenta; el cambio cierra las sesiones activas. La web
  consulta `GET /api/identidad/recuperacion/disponible` antes de mostrar el flujo.
- **Registro de fundación (HU-078):** `POST /api/aliados/fundaciones` (público) recibe `nombre`,
  `ciudad`, `contacto`, `descripcion`, `ubicacion`, `anioFundacion`, `logoUrl?` (opcional), `representante?`
  y los datos de la cuenta (`celular`, `correo`, `contrasena`). Crea cuenta y fundación en una
  transacción y responde 201 `{ usuario, fundacion }` con la fundación `PENDIENTE`; tipo y estado no se
  pueden enviar. Un campo faltante o inválido responde 400 con **todos** los errores a la vez
  (`errores: { campo: mensaje }`) para que el formulario conserve lo ya escrito y marque cada campo.
  Correo repetido → 409. La fundación consulta lo guardado, aun pendiente, con
  `GET /api/aliados/me/fundacion/datos` (`{ fundacion }` con sus datos, estado y los de su cuenta).
  `POST /api/aliados` sigue sin aceptar `FUNDACION`.
- **Inicio de sesión con Google (HU-003, opcional):** con `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`
  (y `GOOGLE_REDIRECT_URI` si no es el valor por defecto) en el entorno. Son **navegaciones**, no `fetch`:
  `GET /api/identidad/google` redirige a Google y `GET /api/identidad/google/callback` es donde vuelve.
  La API responde siempre con una redirección a `WEB_ORIGIN/ingresar?google=<resultado>`:
  `ok` (sesión abierta, cookie `veto_session`), `2fa` (la cuenta tiene verificación en dos pasos:
  el desafío va en el fragmento `#desafio=...` y se completa con `POST /api/identidad/login/2fa`),
  `vincular` (el correo ya tiene cuenta), `registro` (primera vez) o `error` con
  `&motivo=cancelado|proveedor|correo_no_verificado|estado|cuenta_inactiva|cuenta_vinculada|no_disponible`.
  Cancelar, rechazar o fallar en Google **nunca** crea una sesión. Para `vincular` y `registro` la web
  consulta `GET /api/identidad/google/pendiente` (`{ pendiente: { tipo, correo, nombre, requiereCodigo? } }`) y termina con
  `POST /api/identidad/google/vincular` `{ contrasena, codigo? }` (200 + sesión) o
  `POST /api/identidad/google/completar` `{ celular }` (201 + sesión); `DELETE .../pendiente` descarta.
  `GET /api/identidad/google/disponible` indica si el botón debe mostrarse.
  **Cuentas que entran solo con Google** (sin contraseña): `GET /api/identidad/google/estado`
  (con sesión) responde `{ vinculada, sinContrasena }`. Si `sinContrasena` es `true`, para eliminar la cuenta
  la web navega a `GET /api/identidad/google/reautenticar` (Google pide las credenciales de nuevo), vuelve
  con `?google=reauth` y una constancia de 5 minutos de un solo uso en la cookie `veto_reauth`; luego llama a
  `DELETE /api/identidad/me` con `{ confirmacion: "ELIMINAR" }` (sin `contrasena`). Sin constancia responde
  401 con `requiereReautenticacion: true`. Para una cuenta con contraseña, `contrasena` sigue siendo
  obligatoria. Cambiar el correo de una cuenta de Google responde 403. Todas las cookies del flujo son
  `HttpOnly` y solo viajan a `/api/identidad/google`.
- **Revisión de fundaciones (HU-079):** `GET /api/admin/fundaciones/pendientes`,
  `GET /api/admin/fundaciones/:fundacionId`, `PATCH .../:fundacionId/aprobar` y
  `PATCH .../:fundacionId/rechazar` son exclusivos de `EQUIPO_VETO`. Una decisión transiciona
  solamente desde `PENDIENTE`: aprobar deja el aliado `ACTIVO`, rechazar lo deja `RECHAZADO`;
  ambas acciones se registran en `accion_admin` dentro de la misma transacción. La fundación
  consulta su propio resultado con `GET /api/aliados/me/fundacion`. Solo aliados `ACTIVO` pueden
  publicar mascotas en adopción; la base de datos rechaza también las publicaciones de fundaciones
  rechazadas.
- **Moderación de aliados (HU-066):** los endpoints `GET /api/admin/moderacion/servicios`,
  `GET /api/admin/moderacion/productos` y `GET /api/admin/moderacion/fotos` son exclusivos de
  `EQUIPO_VETO` y aceptan el filtro opcional `?estado=PUBLICADO|MARCADO|OCULTO`. Para decidir se usa
  `PATCH /api/admin/moderacion/servicios/:id`, `PATCH /api/admin/moderacion/productos/:id` o
  `PATCH /api/admin/moderacion/fotos/:id`, con cuerpo `{ estado, motivo? }`. `PUBLICADO` aprueba o
  vuelve a publicar; `MARCADO` y `OCULTO` requieren motivo. Cada cambio modifica la publicación,
  registra al administrador, el objetivo, la acción y el motivo en `accion_admin` dentro de la
  misma transacción. `GET /api/admin/moderacion/medios-adopcion` y
  `PATCH /api/admin/moderacion/medios-adopcion/:id` cubren además las fotos y videos de adopción;
  el listado incluye `tipo` (`FOTO` o `VIDEO`), URL y publicación asociada. Los medios de adopción
  tienen moderación individual, y el catálogo público solo devuelve los que están `PUBLICADO`.
  `/fotos` corresponde a fotos de productos; `/medios-adopcion` corresponde a fotos y videos de
  publicaciones de adopción.
- **Moderación de reseñas (HU-063):** `GET /api/admin/moderacion/resenas` es exclusivo de
  `EQUIPO_VETO` y acepta `?estado=PUBLICADO|MARCADO|OCULTO`; devuelve id, nombre del aliado,
  calificación, comentario, estado y fecha en orden descendente, sin datos personales del tutor ni
  paginación. `PATCH /api/admin/moderacion/resenas/:id` recibe `{ estado, motivo? }`. Se permite
  cualquier transición entre estados; `MARCADO` y `OCULTO` exigen motivo no vacío de hasta 500
  caracteres. El cambio actualiza la reseña y agrega responsable, fecha, acción y motivo a
  `accion_admin` dentro de la misma transacción. Si falla la auditoría, el estado se revierte.
- **Gestión de cuentas (HU-067, incluye la suspensión de aliados):** `GET /api/admin/cuentas`
  lista las cuentas y, cuando existe, el aliado asociado; acepta `?estado=ACTIVA|SUSPENDIDA|ELIMINADA`. `PATCH /api/admin/cuentas/:usuarioId/estado` recibe `{ estado: "SUSPENDIDA" | "ACTIVA", motivo? }`; suspender exige motivo y reactivar lo admite opcionalmente. Solo `EQUIPO_VETO` puede consultar o cambiar estados; no se puede alterar la propia cuenta ni reactivar o suspender una cuenta eliminada. La cuenta y la extensión de aliado se muestran juntas porque no existen cuentas independientes de aliados: al suspender una cuenta `ALIADO`, un aliado que estaba `ACTIVO` pasa a `SUSPENDIDO` y deja de estar disponible para nuevas operaciones. Al reactivar la cuenta, el aliado solo vuelve a `ACTIVO` si esa suspensión lo cambió; estados `PENDIENTE`, `RECHAZADO` o suspensiones previas independientes se conservan. Cada transición escribe responsable, fecha y motivo en `accion_admin` dentro de la misma transacción; la sesión de una cuenta suspendida deja de ser válida en la siguiente petición porque identidad solo resuelve cuentas `ACTIVA`.
- **Dashboard operativo (HU-070):** `GET /api/admin/reportes/dashboard` es exclusivo de
  `EQUIPO_VETO` y requiere sesión. Acepta `desde` y `hasta` opcionales como `AAAA-MM-DD`; se deben enviar ambas o ninguna. Sin fechas usa los últimos 30 días calendario, incluido hoy, en `America/Bogota`; los límites son inclusivos. Cada solicitud ejecuta una consulta agregada nueva, responde `Cache-Control: no-store` e incluye `consultadoEn` y `frecuenciaActualizacionSegundos: 60` como intervalo recomendado para que el consumidor vuelva a consultar. No hay caché ni actualización en segundo plano en la API. `actividadUsuarios` cuenta usuarios únicos con al menos una sesión vigente (`sesion` y cuenta `usuario` activa), agrupados por rol. No informa cuántas sesiones tiene cada usuario y representa actividad actual, no una serie histórica de inicios de sesión. `serviciosMasSolicitados` agrupa las filas de `cita` por servicio, incluye todos los estados actuales y devuelve hasta cinco resultados. `ocupacion` agrupa `cita.inicio` por fecha y hora local de Colombia y devuelve hasta cinco valores más ocupados. `rendimiento` usa el estado actual de las citas; las tasas consideran como base solo las citas cerradas (`FINALIZADA`, `NO_ASISTIO`, `CANCELADA`), excluyendo las pendientes y agendadas. Si no hay citas en el periodo, servicios, ocupación y rendimiento indican `estado: "SIN_DATOS"`, con listas vacías y valores `null`; si no hay citas cerradas, las tasas son `null`. Un cero en `usuariosConSesion` significa que ningún usuario tiene una sesión vigente. Errores de lectura son errores HTTP, no métricas en cero. Fechas inválidas o incompletas responden 400; sesión ausente 401; rol diferente 403.
- **Dashboard de ventas del aliado (HU-072):** `GET /api/aliados/me/reportes/ventas` requiere sesión `ALIADO` y resuelve el aliado desde el usuario autenticado; no acepta identificador de aliado como filtro. Acepta `periodo=HISTORICO|DIA|SEMANA|MES|RANGO` (omitido equivale a `HISTORICO`): `DIA` y `SEMANA` requieren `fecha=AAAA-MM-DD`; `MES` requiere `anio` y `mes`; `RANGO` requiere `desde` y `hasta` inclusivos. Los períodos acotados usan calendario `America/Bogota`; la semana va de lunes a domingo. Devuelve solo productos para `TIENDA`, solo servicios para `VET_INDEPENDIENTE`, y ambos bloques más `valorBrutoCombinado` para `CLINICA`; `FUNDACION` responde 403. Productos cuentan unidades e importe bruto (`cantidad * precio_unitario` histórico) de pedidos `ENTREGADO`, atribuidos a su transición a `ENTREGADO`; servicios cuentan solicitudes `AGENDADA`, `FINALIZADA` y `NO_ASISTIO` por `cita.inicio`, y valor bruto (`cita.precio`) solo para citas `FINALIZADA`, atribuido a su transición correspondiente. Cada ranking devuelve hasta cinco elementos y desempata por nombre. La respuesta vacía contiene listas vacías y montos cero; fallos de consulta son errores HTTP. Los valores no representan pagos recibidos.
- **Reporte de citas del aliado (HU-073):** `GET /api/aliados/me/reportes/citas` requiere sesión `ALIADO` y deriva el aliado de la cuenta autenticada. Acepta `periodo=HISTORICO|DIA|SEMANA|MES|RANGO`; `DIA` y `SEMANA` requieren `fecha=AAAA-MM-DD`, `MES` requiere `anio` y `mes`, y `RANGO` requiere `desde` y `hasta` inclusivos. El historial completo no requiere fechas. Los días se calculan desde `cita.inicio` con calendario `America/Bogota`; la semana va de lunes a domingo. Devuelve `totalCitas` y los conteos actuales `agendadas`, `finalizadas`, `canceladas` e `inasistencias`; el total es la suma de esos cuatro estados. Períodos vacíos devuelven ceros y los errores de consulta siguen siendo errores HTTP. El reporte no contiene ingresos ni datos de ventas.
- **Exportar dashboard en PDF (HU-075):** `GET /api/admin/reportes/dashboard/pdf` es exclusivo de
  `EQUIPO_VETO` y requiere sesión. Acepta los mismos query params y filtros validados que el dashboard (HU-074). Responde con el PDF directamente en el cuerpo binario (`Content-Type: application/pdf`) y `Content-Disposition: attachment; filename="reporte-dashboard.pdf"`; el frontend puede tratar el cuerpo como `Blob` para iniciar la descarga. El documento se construye con el resultado del mismo `DashboardService.consultar()` e incluye título, periodo, filtros, actividad de usuarios, totales, tasas y las series de barras, con paginación y numeración de páginas. No añade datos personales. Fechas o filtros inválidos responden 400; la falta de sesión responde 401; rol no permitido, 403; errores de consulta o generación producen una respuesta HTTP de error, nunca un PDF parcial.
- **Filtros del dashboard (HU-074):** el mismo `GET /api/admin/reportes/dashboard` acepta los query
  params opcionales `desde`, `hasta`, `servicioId`, `aliadoId`, `especieId` y `estado`. `desde` y `hasta` deben enviarse juntos, en formato `AAAA-MM-DD`, con `desde <= hasta`; el rango es inclusivo y se interpreta en `America/Bogota`. `servicioId` y `aliadoId` deben ser UUID; `especieId`, un entero positivo; `estado`, uno de `PENDIENTE`, `AGENDADA`, `FINALIZADA`, `NO_ASISTIO` o `CANCELADA`. Todos los filtros enviados se combinan con AND y se aplican al conjunto común de citas antes de calcular los totales, tasas, servicios, fechas y horas ocupadas. La respuesta incluye los filtros seleccionados; las fechas efectivas aparecen en `periodo`. Para limpiar la selección se omiten los filtros opcionales en la siguiente solicitud; sin fechas se vuelve al periodo predeterminado de 30 días y sin filtros de dimensión se consultan todas las citas de ese periodo. `actividadUsuarios` es un conteo actual de usuarios con sesión y no cambia al filtrar citas. Los parámetros inválidos, las fechas incompletas o un rango invertido responden 400 antes de consultar las métricas.
- **Gráficos del dashboard (HU-077):** la respuesta del mismo `GET /api/admin/reportes/dashboard`
  incluye `graficos` junto con los indicadores y totales, en una sola lectura y snapshot. No hay una ruta adicional. Requiere sesión de `EQUIPO_VETO` y respeta los filtros y validaciones de HU-074. Contiene cuatro conjuntos de barras: `serviciosMasSolicitados` (hasta 10, con `referenciaId`, `categoria` y `valor`), `citasPorFecha` (una barra por fecha local con citas), `citasPorHora` (24 barras, de `00:00` a `23:00`) y `citasPorEstado` (un valor por estado del enum). Todos los valores son conteos de citas del mismo subconjunto filtrado; `periodo`, `filtros`, `consultadoEn` y `totalCitas` permiten rotular y contrastar el gráfico. Con cero resultados devuelve `estado "SIN_DATOS"`, `totalCitas: null` y las cuatro listas vacías para no presentar barras vacías como resultados. Responde `Cache-Control: no-store`; los errores de autorización, validación o consulta son respuestas HTTP normales, no series con valores inventados.
- **Indicadores del piloto (HU-071):** `GET /api/admin/reportes/indicadores-piloto` recibe el body
  JSON `{ "desde": "AAAA-MM-DD", "hasta": "AAAA-MM-DD" }`. Es exclusivo de `EQUIPO_VETO`; las dos fechas son obligatorias, inclusivas y se interpretan en `America/Bogota`. El endpoint entrega cinco indicadores y el periodo aplicado: `aliadosActivos` cuenta aliados actualmente `ACTIVO` con cuenta `ACTIVA`, creados dentro del periodo; `citasAgendadas` y `citasFinalizadas` cuentan citas cuyo inicio cae dentro del periodo y cuyo estado actual coincide; `tutoresRecurrentes` cuenta tutores con cuenta activa que tienen al menos dos citas `FINALIZADA` dentro del mismo periodo. Los datos se agregan en una única consulta sobre `aliado`, `usuario` y `cita`, contrastables con esos registros y `v_citas_reporte`; los cambios históricos de estado de aliado no se reconstruyen, por lo que la condición `ACTIVO` es la vigente al consultar. Fechas inválidas o invertidas responden 400. `satisfaccion` se devuelve explícitamente con `disponible: false` y `valor: null` porque ese indicador no forma parte del contrato vigente de HU-071; las reseñas operativas se consultan por los endpoints de HU-061/HU-062.
- **Publicación de mascotas en adopción (HU-080):** una fundación autenticada y `ACTIVO` publica con
  `POST /api/adopciones` enviando `nombre`, `especieId`, `edadMeses`, `sexo`, `tamano` y `ubicacion`;
  `descripcion` es opcional. La API valida todos los campos, crea la publicación en estado inicial
  `DISPONIBLE` y nunca acepta el id de la fundación desde el cliente. El catálogo público se consulta
  con `GET /api/adopciones/catalogo`: lee únicamente `v_catalogo_adopcion`, por lo que solo muestra
  publicaciones `DISPONIBLE` de fundaciones `ACTIVO` y no expone datos que identifiquen la fundación.
- **Gestión de publicaciones (HU-082):** la fundación administra sus publicaciones con
  `GET /api/adopciones/mis-publicaciones`, `PUT /api/adopciones/:id` y
  `PATCH /api/adopciones/:id/estado`. La edición exige los mismos datos obligatorios de HU-080 y
  solo afecta publicaciones propias. Los estados permitidos siguen el flujo
  `DISPONIBLE → PAUSADA | EN_PROCESO | RETIRADA`, `PAUSADA → DISPONIBLE | RETIRADA` y
  `EN_PROCESO → DISPONIBLE | ADOPTADA | RETIRADA`; `ADOPTADA` y `RETIRADA` son terminales.
  El catálogo público solo lee publicaciones `DISPONIBLE`, por lo que pausar, retirar, iniciar un
  proceso o marcar como adoptada impide nuevas solicitudes y las oculta del catálogo.
- **Fotos y video de adopción (HU-084):** `POST /api/adopciones` y `PUT /api/adopciones/:id`
  reciben `fotos` como una lista ordenada de URLs `http`/`https` (máximo 10) y `videoUrl` como
  una URL opcional. La API solo guarda estas URLs en `mascota_adopcion_media`; nunca recibe ni
  almacena archivos binarios. La lista se reemplaza dentro de la misma transacción, por lo que un
  error de validación o persistencia no deja medios parcialmente guardados. Las respuestas del
  listado privado y del catálogo incluyen `fotos` en el orden enviado y `videoUrl` cuando existe;
  el proveedor externo de almacenamiento/CDN es responsable de validar el contenido y el tamaño
  del archivo antes de entregar la URL.
- **Listado de mascotas de la fundación (HU-085):** `GET /api/adopciones/mis-publicaciones`
  devuelve únicamente las publicaciones asociadas a la fundación autenticada e incluye su estado
  actual. Acepta el filtro opcional `?estado=DISPONIBLE|PAUSADA|EN_PROCESO|ADOPTADA|RETIRADA`;
  sin filtro devuelve todas. El estado se consulta directamente en la base, por lo que refleja
  cambios recientes de edición o transición.
- **Estado de solicitudes del tutor (HU-091):** `GET /api/adopciones/mis-solicitudes` requiere sesión y rol `TUTOR` y devuelve solo las solicitudes del tutor autenticado, ordenadas de la más reciente a la más antigua. Cada elemento incluye id, mascota, estado vigente, motivo de decisión (o `null` si no hay uno), fecha de envío y fecha del último cambio de estado. El motivo se devuelve en cualquier fase cuando exista, incluida una explicación de rechazo. La API lee el campo actual `solicitud_adopcion.estado` en cada petición (no usa una copia ni caché), así que refleja cambios del proceso: `ENVIADA`, `EN_REVISION`, `ENTREVISTA`, `APROBADA`, `RECHAZADA`, `ADOPCION_COMPLETADA` o `CANCELADA`. La fecha del último cambio sale de `historial_estado`; si todavía no hay evento asociado, se usa la fecha de creación. Una cuenta sin solicitudes recibe `[]`.
- **Cancelar solicitud (HU-092):** `PATCH /api/adopciones/mis-solicitudes/:solicitudId/cancelar` requiere sesión y rol `TUTOR`; no recibe body, toma el tutor de la sesión y bloquea la fila durante la transacción. Puede cancelar estados `ENVIADA`, `EN_REVISION`, `ENTREVISTA` y `APROBADA`; devuelve `{ id, estado: "CANCELADA", estadoActualizadoEn }`. La base registra el cambio en `historial_estado` con el tutor autenticado. `RECHAZADA`, `ADOPCION_COMPLETADA` y `CANCELADA` son estados no cancelables: responden 409 con el estado y la regla, sin cambiar la solicitud. Si no existe o pertenece a otro tutor responde 404. Al cambiar a `CANCELADA`, la solicitud deja de contar como activa para las reglas del proceso y se libera la restricción de solicitud activa única. Si la solicitud cancelada estaba `APROBADA` y su mascota quedó `EN_PROCESO`, la mascota vuelve a `DISPONIBLE` en la misma transacción, salvo que otra solicitud de esa mascota siga `APROBADA` o `ADOPCION_COMPLETADA`.
- **Solicitudes recibidas por mascota (HU-093):** `GET /api/adopciones/mis-publicaciones/:mascotaId/solicitudes` requiere sesión y rol `ALIADO` con una fundación `ACTIVO`. La API comprueba que la publicación pertenezca a esa fundación; si no existe o es ajena responde 404 sin consultar ni exponer sus solicitudes. Devuelve las solicitudes de esa mascota ordenadas de la más reciente a la más antigua, con nombre e id de la mascota, estado actual, datos personales, hogar, experiencia, motivación, fecha de envío y fecha de actualización del estado. El estado se lee de `solicitud_adopcion` en cada petición y la fecha de cambio de `historial_estado`, para reflejar nuevas solicitudes y transiciones recientes. Si la mascota propia no tiene solicitudes responde `[]`.
- **Revisión y decisiones de adopción (HU-094):** `GET /api/adopciones/mis-publicaciones/solicitudes/:solicitudId` permite a una fundación activa consultar el formulario completo (datos personales, hogar, experiencia y motivación), calificación y decisión previa. Solo se recuperan solicitudes de mascotas de esa fundación; una solicitud ajena o inexistente responde 404. `PATCH /api/adopciones/mis-publicaciones/solicitudes/:solicitudId/decision` recibe al menos uno de `{ estado, calificacion }` y acepta opcionalmente `motivo`. La calificación es un entero de 1 a 5. Los estados válidos avanzan así: `ENVIADA → EN_REVISION → ENTREVISTA → APROBADA → ADOPCION_COMPLETADA`; desde `EN_REVISION` o `ENTREVISTA` también se puede `RECHAZAR`, y una solicitud activa puede cancelarse. No se permite retroceder ni cambiar estados terminales. Rechazar (`RECHAZADA`) o cancelar (`CANCELADA`) exige un motivo no vacío; las demás transiciones pueden llevar motivo opcional. Calificar solo es posible mientras la solicitud está activa. El cambio se valida dentro de una transacción bloqueando la solicitud; se guarda calificación, motivo, responsable autenticado y fecha en `solicitud_adopcion`, y cada transición registra actor, fecha, estado y motivo en `historial_estado`. El resultado se refleja en `GET /api/adopciones/mis-solicitudes` para el tutor. Responde 409 ante transiciones no permitidas o solicitudes ya cerradas, y 400 si faltan datos requeridos.
- **Formulario de solicitud por pasos (HU-090):** el tutor autenticado usa `GET /api/adopciones/:mascotaId/solicitud` para recuperar su borrador y saber `siguientePaso`; devuelve `null` si aún no empezó. `PUT /api/adopciones/:mascotaId/solicitud/pasos/:paso` guarda y valida las etapas en este orden: `datos-personales`, `hogar`, `experiencia` y `motivacion`. En `datos-personales` se pueden enviar opcionalmente `{ nombreCompleto, telefono, cedula, direccion }`: los campos omitidos se completan con la cuenta autenticada cuando estén disponibles; si nombre, teléfono o cédula no se pueden resolver desde el usuario, deben enviarse en el body. La dirección siempre se solicita en el body. La API exige que los cuatro valores estén completos para guardar/avanzar del paso personal; si falta alguno responde 400 indicando el campo. Hogar recibe `{ tipoVivienda, esPropia, permiteMascotas, tieneJardin, personasEnCasa, alergicosEnCasa }` con texto, booleanos y entero positivo validados. Experiencia recibe `{ haTenidoMascotasAntes, tieneMascotasActualmente, descripcionMascotasActuales, experienciaConAnimalesEspeciales }`; si actualmente tiene mascotas, la descripción es obligatoria. Motivación recibe `{ motivacion }` con texto de 10 a 2000 caracteres. Cada paso se valida antes de avanzar; regresar permite reemplazar sus respuestas sin perder las demás, y el `GET` recupera todo lo guardado. `POST /api/adopciones/:mascotaId/solicitud` envía la solicitud cuando están completos los cuatro pasos; responde 201 con id, mascota, estado y fecha. Los borradores se guardan por tutor y publicación en `solicitud_adopcion_borrador` y se eliminan al enviar. En `solicitud_adopcion`, `hogar` y `experiencia` se persisten en columnas JSONB separadas; `0023_hu090_separar_hogar_experiencia_solicitud.sql` migra los datos de la columna combinada anterior. Solo se aceptan publicaciones `DISPONIBLE`; solicitudes activas duplicadas responden 409. Pasos incompletos o fuera de orden responden 400. La migración `0022_hu090_borradores_solicitud_adopcion.sql` crea el almacenamiento temporal.
- **Crear consulta clínica (HU-037):** `POST /api/veterinarios/me/consultas` recibe `citaId`, `motivoConsulta` (obligatorio) y, opcionalmente, `descripcionPropietario`, `estadoMental`, `condicionCorporal`, `comportamiento`, `estadoGeneral`. La cita debe pertenecer al veterinario autenticado y estar `AGENDADA` o `FINALIZADA`; el servidor toma de ella `mascota_id` y asigna `veterinario_id` desde la sesión. La consulta comienza como `ABIERTA`; `id` y `creado_en` los genera la base, y los campos de cierre permanecen `null`. Una segunda consulta para la misma cita responde 409. Responde 201 con el detalle recién creado; después se recupera con `GET /api/veterinarios/me/consultas/:consultaId`.
- **Anamnesis y signos clínicos (HU-038):** `PUT /api/veterinarios/me/consultas/:consultaId/anamnesis` registra o reemplaza únicamente los signos clínicos de una consulta abierta asignada al veterinario autenticado. El body acepta opcionalmente `pesoKg`, `temperaturaC`, `frecuenciaCardiaca`, `frecuenciaRespiratoria`, `pulso`, `mucosas`, `llenadoCapilarSeg`, `glucemiaMgDl` y `presionArterial`. Los valores omitidos se guardan como `null`. El endpoint devuelve el detalle actualizado, incluidos `signosClinicos` (o `null` si aún no existen), y solo permite guardar si la consulta pertenece a ese veterinario y permanece ABIERTA. Mediciones numéricas no pueden ser negativas y los decimales admiten máximo dos posiciones. Los signos se guardan en `consulta_signos_clinicos`, vinculados 1:1 por `consulta_id`. Los campos propios de consulta se reciben únicamente al crearla con el `POST` descrito arriba. El veterinario recupera la información con `GET /api/veterinarios/me/consultas/:consultaId`.
- **Plan clínico (HU-039):** `PUT /api/veterinarios/me/consultas/:consultaId/plan-clinico` crea o reemplaza el plan de la consulta del veterinario autenticado. `listaProblemas` y `diagnosticoPresuntivo` son obligatorios (texto no vacío, hasta 4000 caracteres); `tratamiento`, `examenes` y `observaciones` son opcionales, aceptan texto, `null` o ausencia (máximo 4000 caracteres). Los opcionales omitidos se guardan como `null`; cada `PUT` reemplaza el registro completo, y devuelve el detalle actualizado con `planClinico` (incluye `creadoEn` y `actualizadoEn`). Se almacena en `consulta_plan_clinico`, una fila por consulta. Solo se puede crear o editar mientras la consulta está `ABIERTA`; en consultas cerradas responde 409. Una consulta ajena o inexistente responde 404. `GET /api/veterinarios/me/consultas/:consultaId` también devuelve el plan guardado; si todavía no hay uno, `planClinico` es `null`. La migración `0018_hu039_plan_clinico.sql` crea la tabla y amplía la vista de detalle.
- **Fotos de consulta (HU-040):** `POST /api/veterinarios/me/consultas/:consultaId/fotos` recibe únicamente `{ url }` y guarda esa URL HTTPS en `consulta_media`; no recibe archivos binarios ni acepta otros anexos o metadatos. Una URL inválida o que no use HTTPS responde 400. Solo permite agregar fotos a consultas propias ABIERTAS; una consulta ajena o inexistente responde 404 y una cerrada 409. `GET /api/veterinarios/me/consultas/:consultaId/fotos` lista las URLs solo para el veterinario autenticado responsable, también si la consulta está cerrada; no existe ruta pública. Como se recibe solo la URL, la API no puede inspeccionar el contenido ni verificar que el recurso remoto sea una imagen; tampoco controla el acceso directo a esa URL, que depende del servicio donde está alojada. La migración `0019_hu040_fotos_consulta.sql` crea la tabla.
- **Controles de seguimiento (HU-041):** `POST /api/veterinarios/me/consultas/:consultaId/controles` recibe `{ fechaControl }` como fecha y hora ISO con zona horaria explícita. La fecha debe ser futura y estar dentro del horario laboral del veterinario; cada control reserva exactamente una hora. El intervalo se crea mediante `BloqueosService` en `bloqueo_agenda`, por lo que la disponibilidad lo descuenta y la base rechaza reservas de cualquier servicio que se crucen con él, incluso ante solicitudes concurrentes. Una cita, bloqueo u otro control que ocupe el intervalo responde 409; una consulta ajena/inexistente responde 404 y una cerrada no permite programar ni mover controles. `GET /api/veterinarios/me/consultas/:consultaId/controles` lista los controles de esa consulta, incluyendo `mascotaId`, inicio, fin y marcas de tiempo; solo el veterinario responsable puede consultarlos. `PUT /api/veterinarios/me/consultas/:consultaId/controles/:controlId` mueve un control, conserva su identificador y libera el intervalo anterior en la misma transacción; los errores dejan intacta la reserva anterior. `DELETE /api/veterinarios/me/consultas/:consultaId/controles/:controlId` cancela un control: lo elimina y libera su hora en la agenda dentro de la misma transacción, responde 204 sin cuerpo, 404 si la consulta es ajena o el control no existe en ella y 409 si la consulta está cerrada. El bloqueo que representa un control no se puede borrar desde la gestión común de bloqueos. La migración `0020_hu041_controles_seguimiento.sql` guarda la relación entre consulta y bloqueo.
- **Cierre y correcciones (HU-042):** `PATCH /api/veterinarios/me/consultas/:consultaId/cerrar` cierra una consulta propia ABIERTA. La API toma el usuario de la sesión, registra `cerradaEn`, `cerradaPor` y `cerradaPorNombre`; un segundo cierre responde 409. A partir de ahí no se puede editar ni eliminar la consulta, signos clínicos, plan, fotos o controles por sus endpoints ordinarios. `POST /api/veterinarios/me/consultas/:consultaId/anotaciones` agrega, sin editar el original, `{ campo, texto }` (campo requerido, hasta 120 caracteres; texto requerido, hasta 4000). La respuesta incluye `autorId` y `autorNombre`, y la base genera `creadoEn`; la anotación referencia la consulta mediante `consultaId`. Solo el veterinario responsable puede cerrar o corregir; consulta ajena/inexistente responde 404 y una anotación sobre consulta abierta responde 409. `GET /api/veterinarios/me/consultas/:consultaId/anotaciones` recupera el historial en orden cronológico con el ID y nombre del autor. Las anotaciones son inmutables y se guardan en `consulta_anotacion`; `0021_hu042_cierre_anotaciones_consulta.sql` aplica las restricciones.

## Piezas comunes

- **Autenticación:** `@UseGuards(AuthGuard)` (cookie `veto_session`); el usuario queda en
  `(request as RequestAutenticada).usuario`. Nunca tomes el actor de un header o del body.
- **Roles:** `@UseGuards(AuthGuard, RolesGuard)` + `@Roles('TUTOR')`. Rol incorrecto → 403.
- **Veterinario (HU-014):** `@UseGuards(AuthGuard, VeterinarioGuard)` deja pasar solo a quien tiene
  un perfil de veterinario **activo** en un aliado **activo** (no depende de `usuario.rol`: el
  veterinario independiente es un `ALIADO` con perfil de veterinario). El perfil queda en
  `request.veterinario`; usa siempre ese id, nunca uno de la URL o del cuerpo. Rutas propias:
  `GET /api/veterinarios/me`, `GET /api/veterinarios/me/consultas` y `.../:id`. Para escribir sobre
  una consulta (HU-037–039, 042) llama primero a `ConsultasService.exigirPropia(client, veterinarioId,
consultaId)`: lanza 404 si no es suya.
- **Pertenencia:** filtra por el dueño en el SQL (`WHERE id = $1 AND tutor_id = $2`); si no es suyo
  responde 404 para no revelar que existe.
- **Validación:** `validar(esquema, body)` de `src/common/validacion.ts` responde 400 con
  `{ message, errores: { campo: mensaje } }`; `esErrorPg(error, PG.UNICO)` traduce errores de PostgreSQL.
- **Servicios exportados entre módulos:** `CitasService` (cancelar citas futuras de un tutor, saber si
  un servicio tiene citas), `AliadosService` (verificar administrador, sede activa, aliado activo),
  `MascotasService.perteneceAlTutor`. Reciben el `client` de la transacción de `withUser`.
- **Mascotas (HU-008–010):** un tutor tiene las mascotas que quiera; cada una es un registro aparte
  y toda lectura o escritura filtra por `id` **y** `tutor_id`, así editar una nunca toca a las demás.
- **Ficha de la clínica (HU-013):** `GET /api/aliados/:clinicaId/veterinarios` (pública) muestra la
  foto y la descripción de los veterinarios activos con cuenta activa; el administrador las cambia con
  `PUT .../veterinarios/:veterinarioId/perfil` (`null` o `""` las quita). La web la muestra en
  `/clinicas/[clinicaId]` sin caché, con la inicial del nombre si no hay foto o no carga.
- **Especies que atiende un aliado (HU-021):** `PUT /api/aliados/:aliadoId/especies` guarda y
  actualiza la selección completa; `GET` (público) es la ficha del aliado. Toda búsqueda o filtro
  por especie (HU-025, 026) debe usar la misma regla: `AliadoEspeciesService.atiendeEspecie(db,
aliadoId, especieId)` (un aliado sin especies configuradas no es compatible con ninguna). La base
  la aplica también al reservar: una cita exige que el aliado atienda la especie de la mascota.
  Ejemplo ya implementado: `GET /api/aliados/:aliadoId/servicios?especieId=N`.
- **Confirmación de citas (HU-023):** `PUT /api/aliados/:aliadoId/confirmacion` con `{ "modo": "AUTOMATICA" | "MANUAL" }`;
  `GET` (público) devuelve `{ modo, estadoInicialCita }` para avisar al tutor. **No calcules el estado de la
  cita en la aplicación**: al hacer `INSERT INTO cita` la base lo fija (`AGENDADA` en automático, `PENDIENTE`
  en manual) y devuelve el estado real con `RETURNING estado`; muéstrale ese al tutor. Una cita `PENDIENTE`
  también ocupa el espacio. Aceptarla es `UPDATE cita SET estado = 'AGENDADA'` y rechazarla,
  `'CANCELADA'` (solo el aliado acepta); cualquier consulta de "citas vigentes" debe incluir ambos estados.

  ## HU-015 · Sedes de clínicas

- `GET /api/aliados/:aliadoId/sedes` expone únicamente las sedes activas de una clínica activa.
- `GET /api/aliados/:aliadoId/sedes/gestion` lista las sedes activas e inactivas al administrador
  autenticado de esa clínica; `GET .../sedes/:sedeId` consulta una sede de su clínica.
- `POST /api/aliados/:aliadoId/sedes`, `PUT .../sedes/:sedeId` y
  `PATCH .../sedes/:sedeId/desactivar` crean, actualizan y desactivan sedes. Las escrituras
  requieren rol `ALIADO`, propiedad de la clínica y clínica activa de tipo `CLINICA`.
- `nombre`, `direccion` y `ciudad` son obligatorios; se recortan espacios externos y se limitan a
  120, 250 y 120 caracteres, respectivamente.
- Una sede inactiva no se incluye en el catálogo público ni en los servicios disponibles para
  reservar. La migración `0003_sede_activa_citas.sql` también rechaza nuevas citas para servicios
  presenciales en esa sede; las citas ya existentes no se modifican.

## HU-020 · Reglas de precio

- `GET /api/aliados/:aliadoId/servicios/:servicioId/reglas-precio` consulta las reglas del servicio
  al aliado autenticado que lo administra.
- `PUT` sobre la misma ruta reemplaza la configuración completa con `{ "reglas": [...] }`; una
  lista vacía quita todas las reglas. Cada regla puede combinar especie, rango de peso y rango de
  edad. Un campo omitido o `null` significa que no restringe por esa dimensión.
- Los límites de peso y edad son inclusivos. Los rangos invertidos, valores fuera de los límites
  numéricos de la base y precios negativos o con más de dos decimales se rechazan.
- `GET /api/servicios/:servicioId/cotizacion?mascotaId=...` requiere un tutor autenticado y una
  mascota propia. Usa `fn_precio_servicio`: prevalece la mayor prioridad, a igual prioridad el
  precio mayor; datos necesarios faltantes o ausencia de regla aplicable devuelven el precio base.
- Las reglas pertenecen al módulo `servicios`; el precio de una cita existente es una instantánea
  y no se modifica al cambiar las reglas.
- **Calendario de disponibilidad (HU-022):** el horario semanal se guarda con
  `PUT /api/aliados/:aliadoId/veterinarios/:veterinarioId/horarios` (clínica o veterinario independiente; el
  independiente obtiene su `veterinarioId` en `GET /api/veterinarios/me`). Los días libres y vacaciones son
  bloqueos: `POST | GET /api/aliados/:aliadoId/veterinarios/:veterinarioId/bloqueos` y `DELETE .../:bloqueoId`.
  El tutor consulta `GET /api/aliados/:aliadoId/disponibilidad?servicioId=&desde=&hasta=[&veterinarioId=]`
  (público, máximo 31 días): devuelve los espacios en que el servicio cabe completo, cada uno con su
  `veterinarioId`. **HU-031 debe reservar uno de esos espacios con su `veterinarioId`** y mostrar el `estado`
  que devuelve el `INSERT` (la elección del tutor la guarda HU-029, abajo). Un cambio de horario o un bloqueo responde 409 si deja citas vigentes sin
  cubrir; la respuesta del bloqueo lista esas citas (`citas`). Lee las citas ocupadas solo a través de
  `CitasService.ocupadosEntre` y `vigentesEnIntervalo`.
- **Reservar una cita (HU-029, 030, 031)** vive en el módulo `reservas`, que orquesta disponibilidad (`servicios`),
  veterinarios y especies (`aliados`), mascotas y citas. Es un módulo aparte porque `servicios` ya depende de `citas`
  y ponerlo en cualquiera de los dos crearía una dependencia circular. El tutor (rol `TUTOR`) arma **una reserva en
  curso** (tabla `seleccion_horario`, del módulo `citas`; una por tutor, se conserva 60 minutos desde el último paso y
  sobrevive a recargar la página) y al final la confirma. Los pasos:
  1. **Fecha y hora (HU-029):** `PUT /api/reservas/seleccion` con `{ servicioId, veterinarioId, inicio }` (el `inicio` con
     zona horaria, tal como lo devolvió `GET /api/aliados/:aliadoId/disponibilidad`; el `fin` lo calcula la API con la
     duración del servicio). Solo se acepta un espacio exacto de los que ofrece el calendario de ese veterinario. Si
     no: **400** `{ razon: "PASADO" }` si la hora ya pasó; **409** `{ razon: "OCUPADO" }` si otra cita (pendiente o
     agendada) ya lo ocupa; **409** `{ razon: "NO_DISPONIBLE" }` si el aliado no atiende así (fuera del horario,
     bloqueado, a mitad de un espacio o con otra duración). Cada una trae `message` para mostrar. Elegir otro horario
     reemplaza el anterior y conserva la mascota y el motivo ya escritos.
  2. **Mascota y motivo (HU-030, HU-031):** `PATCH /api/reservas/seleccion` con `{ mascotaId?, motivo? }` (al menos uno;
     solo cambia lo que se envía). La mascota debe ser del tutor (400 `errores.mascotaId`) y de una especie que el aliado
     atienda (409 `codigo: "ESPECIE_NO_ATENDIDA"`). El **motivo** es texto libre de **hasta 500 caracteres**
     (`MOTIVO_CITA_MAX_CARACTERES`): se recortan los espacios de las puntas, un texto vacío o `null` lo quita, y si
     pasa el límite responde **400** con `errores.motivo` = «El motivo admite máximo 500 caracteres (escribiste N)».
     Los caracteres se cuentan como los ve la persona (un emoji es uno), igual que la base. Para el contador de la web
     están `contarCaracteres` y `caracteresRestantesDelMotivo` en `@veto/shared`. El motivo es **opcional**
     (decisión a confirmar; basta con exigirlo en `ReservaService.confirmar` si el equipo lo pide).
  3. **Revisar (HU-031):** `GET /api/reservas/resumen` devuelve los datos principales (fecha y hora, servicio, veterinario,
     mascota, motivo, aliado), el `precio` para esa mascota y el `estadoInicial` en que quedará la cita (`AGENDADA` o
     `PENDIENTE`, según cómo confirma sus citas el aliado). `listo` es `true` solo si se puede confirmar; si no,
     `pendientes` dice qué falta o ya no sirve (`campo`: `horario`, `mascotaId`, `reserva`). No crea nada.
     `GET /api/reservas/seleccion` devuelve lo elegido en cualquier paso, **vuelto a comprobar** (`vigente: false` con la
     `razon` si otra persona tomó el espacio, el aliado lo bloqueó o la hora pasó); `citaId` viene lleno si ya se confirmó.
  4. **Confirmar (HU-031):** `POST /api/reservas`, sin cuerpo (todo sale de la reserva en curso; lo que llegue en el
     cuerpo se ignora). Vuelve a validar todo dentro de una transacción y crea la cita con mascota, servicio, aliado,
     veterinario, fecha, hora y motivo: **201** con el detalle de la cita. El **estado** (`AGENDADA` o `PENDIENTE`) y las
     reglas de horario, bloqueos, solapamiento y especie los fija y valida la base; el `precio` es el de
     `fn_precio_servicio` en ese momento (queda como instantánea). Errores: 404 sin reserva en curso, 400 si falta la
     mascota (`errores.mascotaId`) o la hora ya pasó (`razon`), 409 con `razon` (`OCUPADO`, `NO_DISPONIBLE`) o con
     `codigo` (`ESPECIE_NO_ATENDIDA`, `DUPLICADA` con `citaId`, `YA_CONFIRMADA`).
     **Sin duplicados (doble clic o reintento):** la confirmación bloquea la reserva en curso del tutor, así que dos
     peticiones seguidas se turnan y la segunda recibe **200** con la misma cita y `repetida: true`; el reintento tardío
     (la reserva ya venció) también. Para reservar otra cita hay que volver a elegir fecha y hora (`PUT`): eso reinicia
     la reserva, conserva la mascota y deja el motivo vacío. Además la base impide dos citas vigentes en el mismo espacio
     y dos iguales (misma mascota, servicio y hora). `DELETE /api/reservas/seleccion` descarta la reserva en curso (204).
     **Elegir no reserva el espacio**: solo la confirmación lo ocupa, y si dos tutores confirman el mismo a la vez,
     uno recibe 409 `OCUPADO`.
- **Ver una cita y su motivo (HU-030):** `GET /api/citas/:citaId` (roles `TUTOR`, `ALIADO`, `VETERINARIO`) devuelve la
  cita con el motivo, el precio, la mascota, el servicio, el aliado y el veterinario. Lo ven el tutor de la cita, el
  administrador del aliado y los veterinarios activos de ese aliado (las mismas personas que la base reconoce como «el
  aliado» al finalizar una cita); para cualquier otra persona responde 404, igual que si no existiera. El Equipo Veto
  no lo ve (403). Lee la vista `v_cita_detalle` (migración 0013). Las listas de citas (mis citas, agenda del aliado) no
  existen todavía: deben mostrar el motivo leyendo de esa vista.
- **Cerrar una cita (HU-032, 033)** vive en el módulo `gestion-citas` (aparte de `citas` por la misma razón que
  `reservas`: sus endpoints necesitan los guards de identidad, e identidad ya depende de `citas`). Lo hace el
  **administrador del aliado** o uno de sus **veterinarios activos** (roles `ALIADO` y `VETERINARIO`; es la misma
  definición de «el aliado» que usa `fn_cita_validar`), solo sobre citas de ese aliado:
  - `PATCH /api/citas/:citaId/finalizar` con cuerpo opcional `{ recomendaciones? }`. No lleva observación (si llega, se ignora).
  - `PATCH /api/citas/:citaId/no-asistio` con cuerpo opcional `{ observacion? }`.
    La **observación** (solo en `no-asistio`, máx. 500 caracteres) es una nota interna: queda en `historial_estado.motivo`
    (la columna ya existía) y solo la ve el aliado. Al finalizar no hay observación: lo clínico va en la consulta (HU-037 y
    siguientes) y lo que el tutor debe saber, en las recomendaciones. Las **recomendaciones** (HU-033, máx. 2000, `RECOMENDACIONES_MAX_CARACTERES`) se guardan en
    `cita.recomendaciones` **en la misma sentencia** que el cambio de estado y las ve el tutor en `GET /api/citas/:citaId`
    (campo `recomendaciones`, `null` mientras no haya). Texto vacío o `null` significa «sin observación / sin
    recomendaciones». Respuesta **200**: la cita ya actualizada (la misma forma de `GET /api/citas/:citaId`) más
    `actualizadoEn` y `actualizadoPor`; no hay sobre `{ success, message, data }`, como en el resto de la API.
    **Reglas**, en este orden: 404 `CITA_NO_ENCONTRADA` → 403 `SIN_PERMISOS_CITA` (el permiso se revisa antes que el estado,
    para que un ajeno no sepa cómo está la cita) → 409 `ESTADO_CITA_INVALIDO` (solo se cierra una cita `AGENDADA`; no
    `PENDIENTE`, ni las ya `FINALIZADA`, `NO_ASISTIO` o `CANCELADA`; trae `estadoActual`) → 422 `CITA_NO_FINALIZABLE` (la hora de
    inicio de la cita todavía no llega; se compara con el reloj de la base, `inicio <= now()`, dentro de la sentencia).
    Además 400 `DATOS_INVALIDOS` (con `errores` por campo: el aviso dice cuántos caracteres escribió), 401 `NO_AUTENTICADO` y
    500 `ERROR_INTERNO` (mensaje genérico; el detalle solo queda en el registro del servidor). Todas las respuestas de
    error de estos endpoints llevan `codigo` y `message` (filtro `CodigosDeErrorFilter`, reutilizable).
    **Transacción:** todo ocurre a nombre de quien actúa (`app.usuario_id`, que ya fija `DatabaseService.withUser`): se
    bloquea la cita (`FOR UPDATE`), se revisa todo, se actualiza —`fn_cita_validar` valida la transición sin que se
    repita su lógica, y el trigger anota estado anterior, nuevo, responsable, fecha y observación en el historial— y por
    último se avisa al tutor. Si algo falla, no queda nada a medias. Dos cierres simultáneos de la misma cita: uno gana y
    el otro recibe 409.
    **Aviso al tutor:** `NotificacionesService.crearSinRomper` crea la `notificacion` (`CITA_FINALIZADA` o
    `CITA_NO_ASISTIO`, con `referencia_id` = la cita) **después de aplicar el cambio de estado y dentro de la misma
    transacción, protegida por un `SAVEPOINT`**: si la notificación falla se pierde solo el aviso (queda en el registro) y
    el cambio de estado se confirma igual; si el cambio no se confirma, tampoco queda el aviso.
    `GET /api/notificaciones` (HU-052) requiere sesión y devuelve `{ notificaciones }` con los registros propios
    (`id`, `tipo`, `mensaje`, `referenciaId`, `creadaEn`), sin paginación ni datos de la entidad referenciada. El endpoint
    no cambia `leida_en`; marcar como leída corresponde a HU-054.
    `GET /api/citas/:citaId/historial` (tutor, aliado, veterinarios) lista los cambios de estado de la cita; la observación
    de una inasistencia solo la ven el aliado y sus veterinarios. `NO_ASISTIO` queda como estado final igual que `FINALIZADA` (decisión a
    confirmar; es lo que ya hace `fn_cita_validar`).

## HU-044 · Productos de la tienda

Módulo `comercio`. Solo el **administrador de una tienda activa** (rol `ALIADO`, aliado de tipo
`TIENDA` y estado `ACTIVO`, comprobado con `AliadosService.verificarAdministrador`) gestiona productos,
y solo los suyos. Un producto de otra tienda responde **404**, igual que si no existiera.

- `GET /api/productos/categorias` (público): `[{ id, nombre }]`, las categorías del sistema.
- `GET /api/aliados/:aliadoId/productos?q=&estado=todos|activos|inactivos`: lista del panel, más
  recientes primero. `q` busca por nombre sin distinguir mayúsculas ni tildes (cada palabra debe
  aparecer; `%` y `_` se buscan tal cual). Un `estado` inválido se ignora.
- `GET /api/aliados/:aliadoId/productos/:id`: un producto para editarlo.
- `POST /api/aliados/:aliadoId/productos` (**201**) y `PUT .../:id` (**200**) con
  `{ nombre, categoriaId, precio, stock, descripcion?, fotos? }` (`guardarProductoSchema` de
  `@veto/shared`): nombre de 2 a 120 caracteres, precio en pesos **sin decimales y mayor que 0**,
  stock entero desde 0, descripción hasta 2000 y hasta **5 fotos** (enlaces http/https, sin
  repetir). **El orden de `fotos` es el de la tienda: la primera es la portada.** En `PUT`, las fotos
  enviadas reemplazan a las anteriores. Errores: **400** `{ message, errores: { campo: mensaje } }`
  (`errores.categoriaId` si la categoría no existe; `errores["fotos.N"]` para un enlace concreto).
  Un producto nuevo queda activo.
- `PATCH .../:id/desactivar` y `PATCH .../:id/activar` (**200**): desactivar lo saca de la tienda de
  inmediato y la base rechaza pedirlo; se puede volver a activar y un producto inactivo se puede
  editar. **Nunca se borra**: los pedidos guardan `precio_unitario`, así que cambiar el precio no
  altera pedidos anteriores.
- Respuesta de todos (`ProductoGestion`): `{ id, aliadoId, categoriaId, categoria, nombre,
descripcion, precio, stock, fotos, activo, ocultoPorVeto, creadoEn }`. `ocultoPorVeto` es `true` si
  la moderación (HU-066) lo ocultó: no se ve en la tienda aunque esté activo.
- Migración `0015_hu044_gestion_productos.sql`: `producto_foto.posicion` (1 a 5, única por producto)
  y los límites de nombre, descripción y precio en la base.

## HU-046 · Elegir un producto

- `GET /api/productos/:id` (público): detalle de un **producto visible** (acuerdo A-16: activo, no
  ocultado por moderación y de una tienda activa), con la misma forma que cada elemento de
  `GET /api/productos` (`ProductoCatalogo`: `{ id, aliadoId, aliado, categoriaId, categoria, nombre,
descripcion, precio, stock, fotos, creadoEn }`; fotos en orden, la primera es la portada). Si no
  existe o ya no está visible: **404** `"Este producto ya no está disponible"`; un id que no es
  uuid: **400**. La web lo vuelve a consultar al pulsar "Agregar al carrito" para comprobar que
  sigue visible y cuánto stock queda.
- **El carrito no pasa por la API** (acuerdo A-17): vive en el navegador (`localStorage`, clave
  `veto_carrito`, `frontend/web/src/lib/carrito.ts`) con el formato `Carrito` de `@veto/shared`
  (`{ aliadoId, items: [{ productoId, cantidad }] }`): una sola tienda, sin precios, hasta 99
  unidades por producto y nunca más que el stock (`agregarAlCarrito`). HU-047 debe leer ese mismo
  formato y volver a validar precio y stock al crear el pedido (la base ya descuenta el stock).

## HU-017 · Historia clínica de la mascota (con la anamnesis de HU-037)

Módulo `clinica`. La historia clínica **no es una tabla**: es el encabezado (tutor y mascota) más las
atenciones de la mascota, unidas por el id de cada cita. Cada cita tiene como máximo un **registro
clínico** (fila de `consulta`) con la anamnesis y el **veterinario responsable**.

- **Quién genera el registro:** el administrador del aliado de la cita (elige al responsable entre
  los veterinarios activos de su aliado) o un veterinario activo de ese aliado (queda como
  responsable). Solo si la cita ya empezó y está `AGENDADA` o `FINALIZADA`.
- **Quién lo edita o cierra:** mientras está `ABIERTA`, el responsable o el administrador (el
  administrador puede cambiar al responsable). `CERRADA` ya no cambia; las correcciones son de HU-042.
- `GET /api/citas/:citaId/registro-clinico` (roles `ALIADO`, `VETERINARIO`): `{ registro | null,
permisos: { crear, editar, elegirResponsable }, motivoNoCrear, veterinarios, veterinarioSugeridoId }`.
  Quien no atiende la cita recibe **404**.
- `POST` (misma ruta) con `guardarRegistroClinicoSchema`: `{ veterinarioId?, motivoConsulta,
descripcionPropietario?, estadoMental?, condicionCorporal?, comportamiento?, estadoGeneral? }`
  (motivo obligatorio, cada texto hasta 2000; vacío = sin dato). **201** con el registro; si ya
  existía (reintento) **200** con el mismo, sin cambios. Errores: 400 `errores.campo`
  (`veterinarioId`: "Elige al veterinario responsable" / "Elige un veterinario activo de este
  aliado"), 403 `SIN_PERMISOS_REGISTRO` (un veterinario elige a otro), 409 `ESTADO_CITA_INVALIDO`,
  422 `CITA_NO_INICIADA`.
- `PUT` (misma ruta): reemplaza todos los campos. 409 `REGISTRO_CERRADO`, 403 si no es el
  responsable ni el administrador, 404 `REGISTRO_NO_ENCONTRADO`.
- `PATCH /api/citas/:citaId/registro-clinico/cerrar`: guarda `cerradaEn` y `cerradaPor`; el
  responsable se conserva.
- `RegistroClinico`: anamnesis, `responsable { id, nombre }`, `aliado`, `cita { inicio, fin, estado,
servicio }`, `creadoPor`, `actualizadoEn`, `cerradaEn`, `cerradaPor`.
- `GET /api/mascotas/:mascotaId/historia-clinica` (roles `TUTOR`, `ALIADO`, `VETERINARIO`):
  `{ mascota, tutor (nombre, documento, celular, correo), atenciones: [{ citaId, fecha, servicio,
aliado, veterinario, recomendaciones, registro | null }] }`, de la más reciente a la más antigua.
  La ve **quien atiende a la mascota** (administrador o veterinario activo de un aliado con una cita
  no cancelada con ella), con todos los registros, incluidos los de otros aliados; y el **tutor**,
  solo con los registros cerrados. Para los demás, 404.
- Migración `0017_hu017_historia_clinica.sql`: `creado_por`, `actualizado_en`, `actualizado_por`,
  largo de los textos, responsable activo también al cambiarlo, registro solo sobre citas agendadas
  o finalizadas, y las vistas `v_consulta_detalle` (ampliada) y `v_historia_clinica_encabezado`.

## HU-035 · La cita finalizada queda en el historial de la mascota

- El historial **no es una tabla**: es la vista `v_historial_mascota`, una fila por cita. Al
  finalizar la cita (`PATCH /api/citas/:citaId/finalizar`, HU-032) su entrada aparece sola y
  siempre muestra los datos vigentes (recomendaciones y registro clínico de HU-017).
- **No se duplica:** una fila por cita y como máximo un registro clínico por cita; reintentar la
  finalización responde **409** `ESTADO_CITA_INVALIDO` y no cambia nada.
- Desde la migración `0018_hu035_historial_de_citas.sql` la vista tiene **todas las citas ya
  cerradas con su estado real** (`FINALIZADA`, `NO_ASISTIO`, `CANCELADA`) y suma `estado`, `fin`,
  `veterinario` (el de la cita), `aliado_id` y `tutor_id`. Una cita que no se finalizó nunca aparece
  como finalizada; las `PENDIENTE` o `AGENDADA` no están. Quien solo quiere atenciones realizadas
  (la historia clínica de HU-017) filtra `estado = 'FINALIZADA'`.

## HU-011 · Historial de la mascota para su tutor

- `GET /api/mascotas/:mascotaId/historial` (rol `TUTOR`, solo mascotas propias; si no, **404**):
  `{ mascota: { id, nombre, especie }, eventos: [{ citaId, fecha, estado, servicio, aliado,
veterinario, recomendaciones, registro, registroEnElaboracion }] }`, del más reciente al más
  antiguo. Sin citas cerradas, `eventos` llega vacío.
- Los eventos son las citas ya cerradas de la vista `v_historial_mascota` (HU-035) con su estado
  real (`FINALIZADA`, `NO_ASISTIO`, `CANCELADA`). Las citas próximas no están aquí.
- `recomendaciones` solo en las finalizadas. `registro` es el registro clínico de HU-017 **solo si
  ya está cerrado**; si existe pero sigue abierto, `registro: null` y `registroEnElaboracion: true`.
- Vive en el módulo `clinica` (lee los registros clínicos) y no en `mascotas`, para evitar una
  dependencia circular entre los dos módulos.
