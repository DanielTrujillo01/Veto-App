---
title: "Veto — Informe final del proyecto"
subtitle: "Entrega 7 · Sprint 4 · Presentación final"
lang: es-CO
---

# 1. Portada

| | |
|---|---|
| **Título del proyecto** | **Veto — Plataforma web para tutores de mascotas, clínicas veterinarias, veterinarios independientes, tiendas y fundaciones** |
| Lema | *Cuidamos lo que amas* |
| Nombre del equipo de desarrollo | [COMPLETAR: nombre del equipo] |
| Integrantes y rol Scrum | José Daniel Trujillo Suárez — [VALIDAR: rol] · David Santiago Guerrero — Backend Lead · Johan Andrés [COMPLETAR: apellido] — UX/UI Lead · Jhonier [COMPLETAR: apellido] — QA / DevOps · Juan David Fonseca — [VALIDAR: rol] · [COMPLETAR: nombre real de «Casaviejas»] — [VALIDAR: rol] |
| Product Owner / cliente | [COMPLETAR] |
| Scrum Master | [COMPLETAR] |
| Asignatura / docente | [COMPLETAR] |
| Periodo del proyecto | 25 de octubre – 19 de diciembre de 2026 (4 sprints de 2 semanas) [VALIDAR: fecha de cierre del sprint 4] |
| Repositorio | <https://github.com/DanielTrujillo01/Veto-App> |
| Fecha del informe | 12 de diciembre de 2026 (corte de datos) |

> Las marcas **[COMPLETAR]** son datos que no existen en el repositorio. Las marcas **[VALIDAR]** son datos inferidos del repositorio que el equipo debe confirmar antes de la entrega.

# 2. Resumen ejecutivo

Veto es una plataforma web que reúne en un solo lugar a los tutores de mascotas y a los aliados que los atienden: clínicas, veterinarios independientes, tiendas y fundaciones de adopción, con un Equipo Veto que administra y modera. El objetivo del proyecto fue construir, en cuatro sprints de dos semanas y con un equipo de seis personas, un producto funcional que cubriera las **55 historias de usuario (HU) esenciales** de un backlog de **95 HU** (937,33 horas estimadas, $ 41.417.386 de presupuesto equivalente según la matriz de costos).

**Resultados principales**

| Dimensión | Resultado |
|---|---|
| Alcance | **85 de 95 HU** terminadas (89 %) y **53 de 55 esenciales** (96 %) al corte del 12-dic. Pendientes esenciales: HU-054 (marcar notificaciones como leídas) y HU-065 [VALIDAR]. Se dejó fuera de forma deliberada la monetización (HU-055 a 060). |
| Tiempo | Los tres sprints cerrados terminaron dentro de su ventana (SPI final = 1,00 en S2 y S3). Velocidad media de 219 h/sprint (S1–S3), con tendencia creciente (+20 % en S3). |
| Calidad | 858 casos de prueba automáticos en 98 archivos (API, contratos compartidos y web) y 63 pruebas de reglas en la base de datos. CI obligatorio en cada PR (formato, lint, tipos, migraciones, pruebas). Éxito del CI: 71 % (S2) → 76 % (S3) → 83 % (S4 parcial). |
| Valor entregado | Flujos completos para los cinco actores: registro y acceso seguro (Google, 2FA, recuperación), mascotas e historia clínica, búsqueda y reserva de citas, consulta clínica inmutable, tienda y pedidos, adopción de punta a punta, notificaciones, correos y recordatorios, reseñas, PQRS, moderación y dashboards de gestión. |
| Gestión | Scrum con backlog priorizado por MoSCoW (esencial / condicional / opcional), estimación PERT, seguimiento por valor ganado (SPI) y burndown, y uso sistemático de IA para análisis de HU, implementación, QA y documentación. |

Los dos aprendizajes de gestión más importantes fueron **(1)** la tendencia a concentrar el cierre de HU al final de cada sprint (58 % de las horas en un solo día en S2 y S3) y **(2)** la integración tardía entre la rama de interfaz (`veto-front`) y la de lógica (`develop`/`main`). Ambos se atacaron con acciones concretas de retrospectiva y se reflejan en las métricas del sprint 4.

# 3. Introducción

## 3.1 Descripción del proyecto

**Propósito.** Hoy un tutor de mascotas debe usar canales dispersos (WhatsApp, redes sociales, llamadas) para encontrar un veterinario, agendar, comprar productos o adoptar. Las clínicas y fundaciones pequeñas no tienen una herramienta digital propia para gestionar agenda, historia clínica, pedidos o solicitudes de adopción. Veto conecta a ambas partes en una plataforma web responsive.

**Alcance.** Aplicación web con seis roles (tutor, clínica, veterinario, tienda, fundación y Equipo Veto) organizada en diez dominios funcionales:

| Épica / dominio | Qué cubre |
|---|---|
| Identidad y cuentas | Registro, inicio de sesión, Google OAuth, 2FA con Google Authenticator, recuperación de contraseña, perfil y eliminación de cuenta. |
| Aliados | Clínicas, sedes, veterinarios, especies atendidas, modo de confirmación de citas, registro y aprobación de fundaciones. |
| Mascotas | Perfiles, varias mascotas por tutor, historial y historia clínica. |
| Servicios y agenda | Servicios con reglas de precio por especie/peso/edad, horarios, bloqueos y disponibilidad. |
| Búsqueda | Inicio con buscador, búsqueda por palabra clave y filtros. |
| Citas y reservas | Selección de horario, motivo, reserva, confirmación automática o manual, cancelación/reprogramación, cierre, inasistencia, recomendaciones. |
| Consulta clínica | Anamnesis, signos vitales, diagnóstico, tratamiento, fotos, controles de seguimiento y cierre inmutable con anotaciones trazables. |
| Comercio | Gestión de productos, catálogo, carrito, pedidos, estados, cancelación y detalle. |
| Adopción | Publicación, fotos y video, catálogo anónimo, filtros, formulario por pasos, revisión y seguimiento de solicitudes. |
| Comunicación, calidad y administración | Notificaciones internas, correos, recordatorios, reseñas, PQRS, moderación, estado de cuentas, dashboards, indicadores del piloto y reportes PDF. |

Fuera de alcance por decisión del PO: monetización (suscripciones, comisión, plan Pro y descuentos — HU-055 a 060).

## 3.2 Objetivos del proyecto

**Objetivo general.** Desarrollar, aplicando Scrum en cuatro sprints, una plataforma web funcional que integre en un mismo servicio la atención veterinaria, el comercio de productos y la adopción responsable de mascotas, cumpliendo como mínimo las 55 historias de usuario esenciales del backlog.

**Objetivos específicos.**

1. Permitir a los tutores encontrar aliados y servicios, y reservar citas con disponibilidad real y precio según su mascota.
2. Dar a clínicas y veterinarios herramientas para gestionar agenda, sedes, servicios y una historia clínica que no se pueda alterar después de cerrada.
3. Habilitar a las tiendas para vender productos con control de stock y seguimiento del estado de los pedidos.
4. Digitalizar el proceso de adopción de las fundaciones, desde la publicación hasta la aprobación de solicitudes.
5. Dar al Equipo Veto herramientas de moderación, administración de cuentas e indicadores del piloto.
6. Gestionar el proyecto con Scrum, priorización explícita, métricas de seguimiento (burndown, velocidad, SPI, calidad del CI) y retrospectivas con acciones verificables.
7. Asegurar la calidad con pruebas automáticas, integración continua y reglas de negocio reforzadas en la base de datos.

## 3.3 Contexto

| Contexto | Descripción |
|---|---|
| **Del negocio** | Veto se concibe como una *startup* de servicios veterinarios que combina tecnología, cercanía y enfoque humano (ficha de marca, `FichaDiseno1/2.jpeg`). Genera valor como intermediario entre tutores y aliados; el piloto mide aliados activos, citas agendadas y finalizadas, tutores recurrentes y satisfacción (HU-071). [VALIDAR: cliente real o simulado, ciudad del piloto]. |
| **De uso** | Tutores que usan el móvil o el computador para resolver necesidades de su mascota; aliados pequeños y medianos sin software propio; fundaciones que hoy publican en redes sociales; un equipo administrador que necesita moderar contenido y ver indicadores. Interfaz responsive, en español, sin instalación. |
| **De TI** | Aplicación web (Next.js) desplegada en Vercel, API (NestJS) desplegada en Render, PostgreSQL gestionado en Supabase, correo SMTP (Mailpit en local), Google OAuth y TOTP. Entorno local reproducible con Docker Compose. |
| **De desarrollo** | Proyecto académico de seis estudiantes, cuatro sprints de dos semanas, dedicación parcial compartida con otras asignaturas. Monorepo pnpm en GitHub con ramas por desarrollador (`dev/<nombre>`), `develop` como integración, `veto-front` para la interfaz y `main` protegida. Gestión del backlog en Taiga y uso intensivo de asistentes de IA. |

# 4. Planificación del proyecto

## 4.1 Product Backlog

**Backlog inicial.** El Product Backlog quedó con **95 HU** agrupadas en las épicas de la sección 3.1, cada una con criterios de aceptación. La prioridad se codificó por color en el documento del backlog: **verde = esencial (55 HU)**, **azul = condicional** y **amarillo = opcional** (40 HU entre ambas). La matriz de costos asignó a cada HU un esfuerzo PERT ((O + 4M + P) / 6 más su desviación), para un total de **937,33 h** y **$ 41.417.386** (tarifa de $ 44.186 por hora).

**Ajustes significativos durante el proyecto.**

| Ajuste | Sprint | Motivo |
|---|---|---|
| Refinamiento de las HU con reglas comunes, acuerdos entre historias y DoD (`docs/sprint-2/historias-refinadas.md`). | S2 | Evitar que dos personas implementaran comportamientos distintos para lo mismo (búsqueda, filtros, paginación, permisos). |
| Fusión de HU que se implementan juntas: HU-030+031, 032+033, 044+046, 037+038. | S2–S3 | Comparten pantalla y endpoint. |
| División de HU-048 en HU-048-1 (tutor) y HU-048-2 (tienda). | S3 | Dos actores con permisos distintos. |
| Inclusión anticipada de HU condicionales (acceso avanzado HU-003 a 005, correos y recordatorios HU-051/053, detalle clínico HU-038 a 041, adopción complementaria). | S1–S3 | Capacidad disponible y dependencia técnica de las esenciales. |
| Exclusión de la monetización (HU-055 a 060). | S4 | Sin valor para el piloto y sin capacidad. [VALIDAR con el PO] |
| Matriz de transiciones de pedidos confirmada por el PO (PENDIENTE → CONFIRMADO → DESPACHADO → ENTREGADO; la tienda no cancela). | S3 | Ambigüedad entre HU-047 y HU-049. |

## 4.2 Sprint Planning

Cada sprint empezó con una reunión de planeación en la que el PO presentó las HU candidatas en orden de prioridad, el equipo las refinó, las descompuso en tareas en Taiga (análisis, base de datos, API, pruebas, interfaz y documentación) y comprometió las que cabían en la capacidad. A partir del sprint 2 cada HU tuvo un documento de especificación y uno de tareas para Taiga (`docs/HUs/**/HU-XXX-*.md` y `HU-XXX-tareas-taiga.md`).

| Sprint | Fechas | Objetivo del sprint | Sprint Backlog (HU) | Horas |
|---|---|---|---|---|
| **1** | 26-oct – 7-nov [VALIDAR] | Base técnica (monorepo, modelo de datos, CI) e identidad, aliados, mascotas, servicios y agenda. | HU-001 a 010, 012 a 016, 018 a 023, 078, 079 (23 HU) | 210,67 |
| **2** | 9-nov – 21-nov | Que un tutor encuentre un servicio y reserve; tienda y adopción publicadas. | HU-024 a 033, 044 a 046, 080 a 089 (23 HU) | 203,33 |
| **3** | 23-nov – 5-dic | Cerrar el ciclo de atención (historia clínica y consulta), pedidos, solicitudes de adopción y comunicaciones. | HU-011, 017, 034 a 043, 047 a 053, 090 a 095 (25 HU) | 243,33 |
| **4** | 7-dic – 19-dic [VALIDAR] | Administración, moderación, dashboards y reportes; reseñas y PQRS; integración final, despliegue y cierre. | HU-061 a 064, 066 a 068, 070 a 075, 077 (14 HU al 12-dic) + pendientes: 054, 065, 069, 076 [VALIDAR] | ≈ 163 (est.) [VALIDAR con la matriz] |

## 4.3 Priorización de requisitos

**Técnicas usadas.**

1. **MoSCoW adaptado** (esencial / condicional / opcional, codificado por color): definió el *Minimum Viable Product* de 55 HU y fue el criterio principal para ordenar los sprints.
2. **Estimación PERT por HU** (optimista, más probable, pesimista) en la matriz de costos: permitió comparar el costo de cada HU y medir la velocidad en horas y en pesos.
3. **Dependencias técnicas (mapa de historias)**: primero lo que otras HU necesitan (identidad → aliados → servicios → agenda → reservas → consulta clínica → historial; productos → pedidos; publicación → solicitudes de adopción).
4. **Valor para el usuario y riesgo**: los flujos centrales (reserva de cita, consulta clínica, adopción) se adelantaron; los dashboards se dejaron para el final porque necesitan datos de los demás módulos.
5. **Refinamiento con «decisiones a confirmar con el PO»**: cada especificación de HU terminó con una lista de ambigüedades que el PO resolvió antes de implementar.

**Resultado de la priorización.** Las esenciales avanzaron 18 → 33 → 48 → 53 de 55 por sprint. La lección es que en S2 y S3 se tomaron 8 y 10 HU no esenciales mientras quedaban esenciales pendientes; en S4 se corrigió empezando por las esenciales de administración y reportes.

# 5. Ejecución del proyecto en Scrum

## 5.1 Sprints

### Sprint 1 — Fundaciones del producto (26-oct a 7-nov)

- **Objetivo:** tener la base técnica y los registros de todos los actores.
- **Entregables:** esqueleto del monorepo (web, API, shared, db), ADR de arquitectura, modelo de datos completo (25 tablas, 14 enums, 4 vistas, 16 triggers) con 63 pruebas SQL, CI en GitHub Actions; registro e inicio de sesión (HU-001, 002, 007), Google OAuth (003), recuperación de contraseña (004), 2FA (005), perfil y eliminación de cuenta (006); mascotas (008 a 010); clínicas, veterinarios, sedes, horarios (012 a 016); servicios y reglas de precio (018 a 020); especies y disponibilidad (021, 022); confirmación automática de citas (023); registro y aprobación de fundaciones (078, 079).
- **Resultado:** 23 HU · 210,67 h (lista inferida del repositorio) [VALIDAR].

### Sprint 2 — Encontrar y reservar (9 a 21-nov)

- **Objetivo:** que un tutor busque, elija y reserve un servicio; publicar tienda y adopción.
- **Entregables:** inicio con buscador, búsqueda por palabra clave sin tildes ni mayúsculas, filtros y ordenamiento (024 a 028); calendario, motivo, reserva, cierre y recomendaciones (029 a 033); gestión, catálogo y selección de productos (044 a 046); adopción para fundaciones y catálogo público anónimo (080 a 089); rediseño completo de la interfaz con la ficha de marca y CD a Vercel/Render.
- **Resultado:** 23 de 23 HU (100 %) · 203,33 h · SPI final 1,00. HU-029 se reabrió por un error de zona horaria (UTC) y se corrigió el 20-nov.

### Sprint 3 — Cerrar el ciclo de atención (23-nov a 5-dic)

- **Objetivo:** consulta clínica completa, historial de la mascota, pedidos, solicitudes de adopción y comunicaciones.
- **Entregables:** historial e historia clínica (011, 017, 035, 043); cancelar/reprogramar y consultar citas (034, 036); consulta clínica con anamnesis, signos vitales, diagnóstico, fotos, controles y cierre inmutable (037 a 042); estados, cancelación y detalle de pedidos (047 a 050); correos, notificaciones internas y recordatorios con *worker* (051 a 053); formulario de adopción por pasos, estados, cancelación, revisión con calificación y correo de confirmación (090 a 095); pantallas del sprint (PR #39) y paso a `main` (PR #40, #41).
- **Resultado:** 25 HU · 243,33 h (mejor sprint, +20 %) · SPI final 1,00 · 48 de 55 esenciales.

### Sprint 4 — Administración, reputación y cierre (7 a 19-dic) [en curso al corte]

- **Objetivo:** completar las esenciales de administración y reportes, sumar reseñas y PQRS, integrar y desplegar la versión final.
- **Entregables al 12-dic:** moderación de contenido de aliados, medios de adopción y reseñas (066, 063); estado de cuentas (067); dashboard en tiempo real con filtros, gráficos y exportación a PDF (070, 074, 077, 075); indicadores del piloto (071); reseñas y calificaciones (061, 062, 064); PQRS (068); dashboard de ventas y reporte de citas del aliado (072, 073).
- **Resultado parcial:** 14 HU · ≈ 163 h (est.) · 53 de 55 esenciales. Pendiente: HU-054, HU-065 [VALIDAR], HU-069, HU-076; pasar `develop` a `main` y corregir el despliegue web en Vercel. [COMPLETAR al cierre del sprint]

## 5.2 Gestión de requisitos (cambios, retiros y adiciones de HU)

| Tipo | HU | Descripción |
|---|---|---|
| Adición al alcance comprometido | HU-003, 004, 005 | Acceso avanzado (condicional) incluido en S1 por su bajo costo y su valor de seguridad. |
| Adición | HU-051, 053, 095 | Correos y recordatorios (condicionales), habilitados al tener SMTP y *worker*. |
| Adición | HU-038 a 041 | Detalle de la consulta clínica (condicionales), implementadas junto a HU-037 y 042. |
| Adición | HU-061 a 064, 068, 071, 072, 075, 077 | Reseñas, PQRS e indicadores adicionales en S4. |
| División | HU-048 | HU-048-1 (tutor consulta el estado) y HU-048-2 (tienda lista sus pedidos). |
| Fusión | HU-030+031, 032+033, 044+046, 037+038 | Implementadas como una sola entrega. |
| Reapertura | HU-029 | Error de zona horaria; corregida antes del cierre de S2. |
| Corrección posterior | HU-042, 047 a 050 | Ajustes tras conectar la interfaz con la API (PR #37). |
| Aclaración del PO | HU-047 / HU-049 | Matriz de estados de pedido; la cancelación es solo del tutor. |
| Retiro | HU-055 a 060 | Monetización fuera del alcance del proyecto. [VALIDAR] |
| Pendientes al corte | HU-054, 065, 069, 076 | [COMPLETAR: terminadas en S4 o devueltas al backlog] |

## 5.3 Sprint Retrospective

Las retrospectivas usaron el formato *¿qué funcionó?, ¿qué no funcionó?, ¿qué vamos a cambiar?* y sus acciones se verificaron con datos en el informe de seguimiento del sprint siguiente. [VALIDAR: técnica usada en cada reunión, p. ej. Start/Stop/Continue o estrella de mar].

| Retro | Qué funcionó | Qué mejorar | Acciones acordadas | Efectividad (verificada en el sprint siguiente) |
|---|---|---|---|---|
| **S1** | Modelo de datos con reglas en la base; CI desde el primer día; trabajo en paralelo por dominio. | HU duplicadas (HU-015 implementada dos veces), muchos *hotfix* de formato, interfaz desacoplada de la API. | Refinar las HU con reglas comunes y acuerdos entre historias antes de implementar; ramas por desarrollador; prompts de IA comunes. | **Efectiva:** no hubo trabajo duplicado en S2; el documento de historias refinadas se volvió la norma. |
| **S2** | 100 % del compromiso; +266 pruebas; rediseño con ficha de marca. | 91 % de las horas cerradas en 2 días; 0 de 5 PR con revisión; interfaz solo en `veto-front`; un PR mezclado con CI en rojo. | (1) Integrar la interfaz a `develop`; (2) revisar PR antes de mezclar; (3) CI verde antes de mezclar; (4) registrar horas reales; (5) priorizar esenciales; (6) distribuir el cierre. | **Parcial:** (1) y (2) hechas (4 de 5 PR con revisión); (3) y (5) parciales; (4) y (6) no se lograron. |
| **S3** | Mejor velocidad (243 h); revisión de PR; documentación y reporte de QA por HU. | Sin cierres los primeros 6 días (SPI 0,22 al día 7); 5 HU corregidas después de mezclar; formato sigue fallando el CI; `main` 55 commits atrás. | (1) PR `develop → main` y arreglar el CD; (2) empezar por las 7 esenciales pendientes; (3) primer cierre antes del día 4; (4) chequeo local de formato; (5) prueba de integración por HU. | **Mayormente efectiva:** (1) `main` actualizada el 5-dic; (2) 5 de 7 esenciales cerradas; (3) primeras HU cerradas el 8–9-dic (días 2–3); CI 83 % de éxito. El CD web en Vercel sigue fallando. |
| **S4** | [COMPLETAR en la retrospectiva final] | [COMPLETAR] | [COMPLETAR] | — |

## 5.4 Requisito innovador

> **[COMPLETAR / VALIDAR]** El repositorio no documenta explícitamente cuál fue el requisito innovador ni las sesiones de Design Thinking. A continuación se propone una redacción con base en lo implementado; el equipo debe confirmar el requisito elegido y adjuntar las evidencias (fotos de talleres, tablero de Miro/FigJam, entrevistas).

**Requisito propuesto:** *Adopción responsable con evaluación estructurada y privacidad de la fundación* (HU-081, 087, 090, 094, 095) — formulario de adopción por pasos (datos personales, hogar, experiencia y motivación) con borrador guardado, que la fundación califica, aprueba o rechaza con motivo obligatorio; catálogo público que no revela la fundación y muestra una ubicación aproximada de la mascota; notificaciones y correo en cada cambio de estado. [Alternativas si el equipo eligió otro: precio dinámico por especie, peso y edad (HU-020); historia clínica inmutable con anotaciones trazables (HU-042); indicadores del piloto (HU-071).]

**Técnicas de Design Thinking aplicadas** [VALIDAR cada una]:

| Fase | Técnica | Evidencia |
|---|---|---|
| Empatizar | Entrevistas a tutores, una clínica y una fundación; mapa de empatía. | [COMPLETAR: enlace o anexo] |
| Definir | *Personas* (tutor, aliado, fundación) y enunciado «¿Cómo podríamos…?». | [COMPLETAR] |
| Idear | Lluvia de ideas y priorización (matriz impacto/esfuerzo). | [COMPLETAR] |
| Prototipar | Ficha de marca (`FichaDiseno1.jpeg`, `FichaDiseno2.jpeg`), prototipo en Figma Make (`frontend/figma/`) y guía de componentes (`/componentes`). | En el repositorio. |
| Evaluar | Pruebas con usuarios sobre el prototipo y la versión desplegada; ajustes de la interfaz en S2 (rediseño con la ficha de marca). | [COMPLETAR] |

# 6. Componente técnico

## 6.1 Video demo

- **Video demo de todas las funcionalidades:** [COMPLETAR: enlace]
- **Video de la Sprint Review (entrega 7):** [COMPLETAR: enlace]
- **Aplicación desplegada:** web [COMPLETAR: URL de Vercel] · API [COMPLETAR: URL de Render]/api/docs

Guion sugerido (≈ 10 min): (1) tutor se registra con Google y activa 2FA → crea mascota; (2) busca un servicio, filtra, ve el precio para su mascota y reserva; (3) la clínica confirma, el veterinario registra la consulta y la cierra; (4) el tutor ve el historial clínico y recibe recordatorio/notificación; (5) compra en la tienda y la tienda cambia el estado del pedido; (6) fundación publica una mascota, tutor envía solicitud, fundación la califica y aprueba; (7) tutor deja reseña y PQRS; (8) Equipo Veto modera, cambia el estado de una cuenta y exporta el dashboard a PDF.

## 6.2 Justificación de la arquitectura definida

La arquitectura se registró en el ADR 0001 (`docs/adr/0001-arquitectura.md`).

| Decisión | Justificación |
|---|---|
| **Monolito modular** (NestJS) en lugar de microservicios | Equipo de 6 personas y 8 semanas: un solo despliegue reduce el costo operativo. Cada dominio es un módulo dueño de sus tablas y no accede a las de otro, de modo que un módulo podría extraerse después si se vuelve cuello de botella. |
| **Monorepo pnpm** (web, API, shared, db, docs) | Un cambio que toca base de datos, API y pantalla va en un solo PR; un solo CI. |
| **TypeScript en todo el stack** y contratos compartidos con **Zod** (`@veto/shared`) | Las mismas reglas de validación en el formulario y en la API; menos errores de integración. |
| **PostgreSQL con migraciones SQL** (sin ORM) | El modelo usa triggers, restricciones de exclusión (citas sin solapamiento), columnas calculadas y funciones que un ORM no modela bien. Las reglas críticas se cumplen aun con escrituras directas a la base. |
| **Contrato OpenAPI** (`/api/docs`) | La web solo habla con la API por HTTP; el contrato documentado permite trabajar en paralelo frontend y backend. |
| **Auditoría con `withUser()`** | Cada escritura a nombre de un usuario fija `app.usuario_id` en la transacción; la base registra quién cambió cada estado (citas, pedidos, consulta clínica). |
| **Lo que se evitó a propósito** | Microservicios, GraphQL, Kubernetes, Redis, colas y NoSQL: ninguna HU esencial los necesitaba. Los recordatorios usan un *worker* sobre el mismo PostgreSQL con idempotencia. |
| **Despliegue** | Web en Vercel, API en Render, base en Supabase; CI/CD con GitHub Actions; Docker Compose con Mailpit para una demo local reproducible. |

**Cifras del producto (rama `develop`, 12-dic):** 38 controladores y 170 endpoints, ≈ 17.500 líneas de código en la API, 45 páginas web, migraciones 0001–0026, 858 casos de prueba automáticos en 98 archivos y 63 pruebas de reglas de la base.

## 6.3 Diagramas de arquitectura y mockups

![Figura 1. Arquitectura de Veto: monolito modular con contratos compartidos.](img/arquitectura.png){width=100%}

Otros artefactos disponibles en el repositorio:

- **Diagramas entidad-relación por módulo:** `docs/diagramas_er.html` y `docs/diagramas_er.md`; decisiones del modelo en `docs/modelo-de-datos.md`.
- **Mockups y prototipo:** prototipo navegable en Figma Make (`frontend/figma/`: inicio del tutor, layouts público, de autenticación y de aliado, y guía de marca) [COMPLETAR: enlace de Figma].
- **Identidad visual:** `FichaDiseno1.jpeg`, `FichaDiseno2.jpeg` y `Logo.jpeg` (paleta Veto Burgundy, tipografías Sora y DM Sans).
- **Guía de componentes** en la aplicación: ruta `/componentes`.
- [COMPLETAR: capturas de las pantallas principales de la versión final].

# 7. Seguimiento y control

Unidad de medida: **horas de esfuerzo estimado** de la matriz de costos (1 h = $ 44.186). Una HU se considera terminada cuando cumple su DoD y su PR está mezclado en `develop`.

## 7.1 Burndown chart del proyecto

![Figura 2. Burndown del proyecto (release burndown) en horas pendientes de las 95 HU.](img/burndown-proyecto.png){width=95%}

| Corte | Horas terminadas (acum.) | Horas pendientes | Ideal | Desviación |
|---|---|---|---|---|
| Inicio | 0 | 937,33 | 937,33 | — |
| Fin S1 | 210,67 | 726,67 | 703,00 | −23,7 h |
| Fin S2 | 414,00 | 523,33 | 468,67 | −54,7 h |
| Fin S3 | 657,33 | 280,00 | 234,33 | −45,7 h |
| Fin S4 (est.) | ≈ 820,7 | ≈ 116,7 | 0 | ≈ −116,7 h [VALIDAR] |

**Análisis.**

- El proyecto avanzó de forma casi paralela a la línea ideal durante los tres primeros sprints; la desviación se mantuvo entre 24 y 55 h (menos de un cuarto de sprint).
- Al cierre, la brecha restante (~117 h) corresponde casi por completo a HU **no esenciales** y en gran parte a la monetización retirada (HU-055 a 060). Medido contra las 55 esenciales, el avance es de 96 %.
- **Dentro de cada sprint** el burndown no fue lineal: en S2 y S3 no hubo cierres en los primeros 6 días y el 58 % de las horas se cerró en un solo día (ver informes de seguimiento de S2 y S3). En S4 las primeras HU se cerraron en los días 2 y 3. [COMPLETAR: burndown diario del sprint 4]

![Figura 3. HU terminadas acumuladas: total (de 95) y esenciales (de 55).](img/burnup-hu.png){width=95%}

## 7.2 Velocity

![Figura 4. Velocidad por sprint en horas de HU terminadas.](img/velocidad.png){width=95%}

| Sprint | HU | Horas | Costo equivalente | Variación |
|---|---|---|---|---|
| 1 | 23 | 210,67 | $ 9.308.602 | — |
| 2 | 23 | 203,33 | $ 8.984.568 | −3 % |
| 3 | 25 | 243,33 | $ 10.752.024 | +20 % |
| 4 (al 12-dic) | 14 | ≈ 163 (est.) | ≈ $ 7.200.000 | [VALIDAR con la matriz] |
| **Promedio S1–S3** | **24** | **219,11** | **$ 9.681.731** | |

**Análisis.** La velocidad fue estable en S1–S2 (≈ 205 h) y creció 20 % en S3, cuando el equipo ya dominaba la arquitectura, los prompts de IA y el flujo de PR. La velocidad del sprint 4 es menor por diseño: se reservó cerca del 30 % de la capacidad para integración, estabilización, despliegue y documentación final, como se acordó en la retrospectiva de S3. Usar la velocidad media (219 h) para planear permitió prever desde S2 que el 100 % del backlog (937 h ≈ 4,3 sprints) no cabía y que la decisión correcta era asegurar las esenciales.

## 7.3 Gestión de riesgos

| # | Riesgo | Prob. / Impacto | Mitigación aplicada | Efectividad |
|---|---|---|---|---|
| R1 | El alcance (95 HU, 937 h) supera la capacidad de 4 sprints (≈ 876 h). | Alta / Alto | Priorización MoSCoW; las 55 esenciales como compromiso mínimo; retiro de la monetización. | **Alta:** 96 % de las esenciales. |
| R2 | Integración tardía entre interfaz y API (ramas `veto-front` y `develop`). | Alta / Alto | PR de integración por sprint (#29, #39), contrato OpenAPI, PR #37 de correcciones. | **Media:** se integró, pero al final de cada sprint y con 5 HU corregidas en S3. |
| R3 | Concentración del trabajo al final del sprint (síndrome del estudiante). | Alta / Medio | Plan de entrega por días, revisión del burndown en la daily, primer cierre antes del día 4. | **Baja en S2–S3, mejor en S4.** |
| R4 | Errores de calidad al mezclar (formato, pruebas, migraciones). | Media / Medio | CI obligatorio, plantilla de PR con lista de verificación, revisión por pares, Prettier. | **Media:** CI 71 % → 76 % → 83 %; el formato siguió siendo la causa principal de fallos. |
| R5 | La rama desplegada (`main`) desactualizada y CD fallando. | Media / Alto | PR `develop → main` al cierre de S3 (#40, #41); API desplegada en Render. | **Parcial:** API OK; el despliegue web en Vercel falla en el CD. [COMPLETAR: solución] |
| R6 | Errores de zona horaria en la agenda. | Media / Alto | Uso de `timestamptz`, corrección UTC (HU-029) y pruebas. | **Alta:** sin reincidencias. |
| R7 | Dependencia de servicios externos (SMTP, Google OAuth, Supabase por IPv6). | Media / Medio | Variables de entorno validadas, Mailpit en local, *pooler* de Supabase, funcionalidad degradable. | **Alta.** |
| R8 | Conflictos de migraciones (números repetidos 0003, 0007, 0012, 0013, 0015, 0018). | Media / Bajo | Migrador por nombre de archivo; regla «no editar migraciones aplicadas». | **Media:** sin fallos, pero el orden es ambiguo. |
| R9 | Sin registro de horas reales (no se puede calcular el CPI). | Alta / Bajo | Se propuso hoja de horas por HU. | **Baja:** no se implementó. |
| R10 | Disponibilidad del equipo por otras asignaturas. | Alta / Medio | Ramas por persona, trabajo asíncrono, tareas pequeñas en Taiga. | **Media.** |

## 7.4 Otras estrategias y métricas (PMI Ágil)

| Métrica / práctica | Uso en el proyecto |
|---|---|
| **Valor ganado (EVM ágil): SPI y SV** | VG = horas de HU terminadas; VP = avance lineal. SPI final 1,00 en S2 y S3, con valores bajos a mitad de sprint (0,62 y 0,22 al día 7) que alertaron la concentración del trabajo. El CPI no se pudo calcular sin horas reales. |
| **Avance de alcance** | HU terminadas ÷ comprometidas (100 % en S2 y S3) y avance de esenciales (18 → 33 → 48 → 53). |
| **Calidad del CI y de la revisión** | % de ejecuciones exitosas, % de PR aprobados al primer intento, % de PR con revisión (0/5 → 4/5), tiempo de mezcla, HU corregidas después de mezclar. |
| **Crecimiento de pruebas** | 626 → 660 (S2) → 783 (S3) → 858 casos (S4). |
| **Definition of Done por HU** | Checklist en cada especificación (endpoint, permisos, transacción con `withUser`, pruebas, OpenAPI) y reporte de QA por HU con veredicto (*aprobada / aprobada con observaciones*). |
| **Radiadores de información** | Tablero Taiga (Kanban de tareas), informes de seguimiento por sprint con semáforo (alcance, cronograma, calidad, integración). |

# 8. Herramientas de apoyo a la gestión

## 8.1 Beneficio del uso de las herramientas

| Herramienta | Uso | Beneficio |
|---|---|---|
| **Taiga** | Product Backlog, épicas, sprints, tareas por HU (archivos `*-tareas-taiga.md`). | Visibilidad del avance y reparto de tareas; base del burndown. |
| **GitHub** (repositorio, PR, revisiones, CODEOWNERS, plantilla de PR) | Control de versiones, revisión por pares, trazabilidad HU → commit → PR. | Toda la evidencia de las métricas salió de GitHub. |
| **GitHub Actions** (CI/CD) | Formato, lint, tipos, migraciones, pruebas SQL y de código en cada PR; despliegue a Render y Vercel. | Detectó errores antes de mezclar; medición objetiva de la calidad. |
| **Hoja de cálculo – matriz de costos** | Estimación PERT, costo por HU, velocidad, burndown y SPI. | Convierte el avance en horas y pesos; permite el análisis de valor ganado. |
| **Figma / Figma Make** | Prototipo, ficha de marca y guía de componentes. | Alineó la interfaz antes de programarla; evitó componentes duplicados. |
| **Swagger / OpenAPI** | Contrato vivo de la API. | Frontend y backend trabajaron en paralelo. |
| **Docker Compose + Mailpit** | Entorno local idéntico para todos, con base y correo de prueba. | Menos «en mi máquina funciona»; demos reproducibles. |
| **Supabase, Render, Vercel** | Base de datos, API y web en la nube. | Producto accesible para el cliente sin instalar nada. |
| [COMPLETAR: WhatsApp / Discord / Meet] | Comunicación diaria y reuniones Scrum. | [COMPLETAR] |

## 8.2 Uso de inteligencia artificial

| Herramienta | Etapa | Cómo se usó |
|---|---|---|
| **Claude Code** (Anthropic) | Gestión y desarrollo | Prompts versionados en `docs/prompts/`: contexto del proyecto (`00_context`), análisis funcional y descomposición de HU en tareas Taiga (`01_HUs`), implementación (`02_Implement`), QA y reportes de testing (`03_test`), cierre documental (`04_docs`) y mensajes de commit (`05_commit`). También generó los informes de seguimiento de S2 y S3, el refinamiento de historias y este informe. |
| **GitHub Copilot** | Desarrollo | Asistencia en código y una rama de migración a Supabase (`copilot/migrate-to-supabase-postgresql`). [VALIDAR] |
| [VALIDAR: IA generativa de imágenes / ChatGPT] | Diseño | Ficha de marca y fotografías de referencia. [VALIDAR] |

**Controles aplicados al uso de IA:** la IA trabajó siempre sobre el contexto del repositorio (código, migraciones, ADR) y no sobre suposiciones; cada documento marcó como **[VALIDAR]** lo que no podía confirmar; todo cambio pasó por CI y revisión humana; los reportes de QA declaran explícitamente lo que no se verificó.

## 8.3 Enlaces de acceso

| Herramienta | Enlace |
|---|---|
| Repositorio GitHub | <https://github.com/DanielTrujillo01/Veto-App> |
| GitHub Actions (CI/CD) | <https://github.com/DanielTrujillo01/Veto-App/actions> |
| Taiga | [COMPLETAR] |
| Figma / Figma Make | [COMPLETAR] |
| Matriz de costos | [COMPLETAR] |
| Aplicación web | [COMPLETAR: URL de Vercel] |
| API y documentación OpenAPI | [COMPLETAR: URL de Render]/api/docs |
| Video demo / Sprint Review | [COMPLETAR] |

> Recuerden dar acceso de lectura al docente en Taiga, Figma y el repositorio (si es privado).

# 9. Evaluación y lecciones aprendidas

## 9.1 Evaluación del proyecto

**Cumplimiento de objetivos.**

| Criterio | Meta | Resultado | Valoración |
|---|---|---|---|
| Tiempo | 4 sprints | 4 sprints; S2 y S3 cerraron con SPI 1,00. | Cumplido |
| Alcance mínimo | 55 HU esenciales | 53 (96 %) [VALIDAR al cierre] | Cumplido casi en su totalidad |
| Alcance total | 95 HU | 85 (89 %) | Superior al mínimo comprometido |
| Calidad | CI verde y pruebas por HU | 858 casos automáticos, 63 pruebas SQL, QA por HU | Cumplido con observaciones (build web en CD) |
| Valor | Flujos completos por actor | Los seis roles tienen sus flujos principales de punta a punta | Cumplido |

**Puntos fuertes.**

- Arquitectura sencilla y bien documentada (ADR, modelo de datos, contexto para IA) que permitió que seis personas trabajaran en paralelo sin bloquearse.
- Reglas de negocio críticas protegidas en la base de datos y probadas (citas sin solapamiento, consulta inmutable, stock).
- Disciplina de documentación por HU: especificación, tareas, reporte de QA.
- Medición objetiva y comparable entre sprints (mismas 5 métricas, mismo método).
- Uso maduro de la IA, con contexto, revisión humana y marcas de validación.

**Áreas de mejora.**

- Distribuir el trabajo durante el sprint en lugar de concentrarlo al final.
- Integrar interfaz y API por HU, no por sprint.
- Registrar horas reales para medir costo (CPI) y precisión de la estimación.
- Proteger `develop` y `main` con CI obligatorio y un chequeo de formato local (*pre-commit hook*).
- Formalizar las actas de daily, review y retrospectiva con fecha y asistentes.

## 9.2 Lecciones aprendidas (a partir de las retrospectivas)

1. **Un DoD sin integración no es un DoD:** una HU «terminada» en la API pero no conectada a la interfaz genera retrabajo (5 HU corregidas en S3).
2. **El SPI a mitad de sprint es la alarma temprana:** un SPI de 0,22 el día 7 anunció el cierre apresurado; revisarlo en la daily permite replanear a tiempo.
3. **Refinar antes de implementar ahorra más de lo que cuesta:** el documento de historias refinadas eliminó el trabajo duplicado del S1.
4. **Priorizar es decir que no:** tomar HU no esenciales mientras faltan esenciales da velocidad pero no valor; la monetización se retiró a tiempo.
5. **La automatización del formato evita fallos tontos:** la mayoría de los CI fallidos fueron por formato.
6. **La IA multiplica la productividad cuando tiene buen contexto** (prompts y documentos de contexto versionados) y siempre pasa por revisión humana.
7. **Las reglas en la base de datos dan seguridad:** los errores de la API no pudieron romper la integridad de citas, pedidos ni consultas.

## 9.3 Recomendaciones para futuros proyectos con Scrum

- Definir desde la planeación un **plan de entrega por días** y una meta de primer cierre (día 3–4).
- Incluir en el DoD la **integración con la interfaz y una prueba de integración** por HU.
- Usar **una sola rama de integración** y PR pequeños; evitar ramas de larga vida como `veto-front`.
- **Registrar horas reales** desde el sprint 1 (Taiga lo permite) para calcular CPI y mejorar la estimación.
- Activar **protección de ramas y hooks de pre-commit** desde el día 1.
- Mantener el **mismo conjunto de métricas** en todos los sprints para poder compararlas.
- Reservar **20–30 % de la capacidad del último sprint** para estabilizar, desplegar y documentar.
- Documentar el **contexto del proyecto para la IA** desde el inicio y versionar los prompts.

## 9.4 Sección final con aprendizajes

### Buenas prácticas identificadas

| Gestión | Desarrollo |
|---|---|
| Backlog priorizado por MoSCoW y estimado con PERT. | Monolito modular con dominios dueños de sus tablas. |
| Documento de especificación + tareas Taiga + reporte de QA por HU. | Contratos compartidos con Zod entre web y API. |
| Informe de seguimiento por sprint con semáforo y acciones verificables. | Migraciones SQL versionadas y nunca editadas. |
| Acciones de retrospectiva medidas en el sprint siguiente. | Reglas críticas en triggers y restricciones, con pruebas SQL. |
| Decisiones a confirmar con el PO al final de cada especificación. | Conventional Commits, PR con plantilla y revisión, CI obligatorio. |
| Ramas por desarrollador e integración por PR. | Auditoría con `withUser()` y respuestas 404 para recursos ajenos. |
| Prompts de IA versionados y reutilizables. | Entorno local reproducible con Docker Compose y Mailpit. |

### Análisis a la luz de los resultados de aprendizaje (RA)

**RA-1 · Aplica técnicas y métricas de seguimiento de un proyecto de software, considerando las necesidades del cliente, para organizar y supervisar las actividades del proyecto.**
El equipo organizó el trabajo con un backlog priorizado según el valor para el cliente (55 HU esenciales), estimó con PERT y supervisó cada sprint con cinco métricas constantes: avance de alcance, velocidad, burndown, SPI (valor ganado) y calidad del CI. Las métricas no solo se reportaron: generaron decisiones (priorizar esenciales, integrar `develop → main`, primer cierre antes del día 4), cuyo efecto se midió después. Pendiente de mejora: medir costo real (CPI).

**RA-2 · Identifica y aplica conceptos acerca de la creación y gestión de equipos, cuando forma parte de un equipo de proyecto, con el fin de facilitar la comunicación y coordinación entre los miembros del equipo.**
Se definieron roles claros (Backend Lead, UX/UI Lead, QA/DevOps, [COMPLETAR roles Scrum]) y responsables por carpeta (CODEOWNERS). La coordinación se apoyó en acuerdos escritos (CONTRIBUTING, historias refinadas con «acuerdos entre historias», plantilla de PR) y en la revisión por pares, que pasó de 0 de 5 PR revisados en S2 a 4 de 5 en S3. Las ramas por persona y los módulos por dominio permitieron trabajo paralelo sin conflictos frecuentes. [COMPLETAR: cómo se resolvieron desacuerdos y cómo evolucionó el equipo (Tuckman)].

**RA-3 · Comprende conceptos básicos de la innovación para proyectos de base tecnológica.**
Veto se planteó como una *startup* que combina servicios veterinarios, comercio y adopción en una sola plataforma, con una propuesta de valor e identidad de marca definidas. El equipo aplicó Design Thinking (empatía con tutores, aliados y fundaciones; prototipos en Figma Make) para el requisito innovador [COMPLETAR/VALIDAR], definió indicadores de éxito del piloto (HU-071) para validar la hipótesis de negocio y usó IA generativa como herramienta de innovación en el propio proceso de desarrollo.

**RA-4 · Participa en la gestión y desarrollo de un proyecto de software, formando parte de un equipo de trabajo, realizando las tareas asignadas y presentando los resultados del proyecto a los interesados de este.**
Los seis integrantes aportaron código y documentación (≈ 185 commits en `main` y más en `develop`, 45 PR). Los resultados se presentaron en cada Sprint Review y en esta entrega final, con el video demo, la evaluación del cliente y el acta de cierre. [COMPLETAR: aporte de cada integrante, p. ej. tabla de HU por persona].

| Integrante | Áreas / HU principales (según el repositorio) [VALIDAR] |
|---|---|
| David Santiago Guerrero | Base de datos (Supabase), login, veterinarios, horarios, 2FA, adopción para fundaciones (080–085), consulta clínica (037–042), solicitudes de adopción (090–094), CD, administración y dashboards (066–077). |
| Jhonier [COMPLETAR] | Veterinarios, sedes, reglas de precio, revisión de fundaciones, búsqueda y filtros (024–026, 045, 088), pedidos (047–050), correos, notificaciones y recordatorios (051–053, 095), reseñas, PQRS y reportes del aliado (061–064, 068, 072, 073), entorno Docker y prompts. |
| Juan David Fonseca | Validación común y guard de roles, perfil y cuenta (006), mascotas (008–010), servicios (018), productos (044, 046), historial e historia clínica (011, 017, 035). |
| José Daniel Trujillo Suárez | HU-001, 007, 015, 019; pedidos y detalle de servicios/productos; cancelar y consultar citas (034, 036, 043); integración a `main`. |
| Johan Andrés [COMPLETAR] | Interfaz web (migración a Next.js, flujos de autenticación, panel del aliado), rediseño con la ficha de marca, pantallas de los sprints 2 a 4. |
| [COMPLETAR: «Casaviejas»] | Esqueleto inicial del monorepo, HU-003, 014, 021, 022, 023, 078, agenda y reservas (029–033), correcciones de integración. |

# Anexo A. Estado de las 95 HU por sprint

| Sprint | HU terminadas |
|---|---|
| S1 | 001, 002, 003, 004, 005, 006, 007, 008, 009, 010, 012, 013, 014, 015, 016, 018, 019, 020, 021, 022, 023, 078, 079 |
| S2 | 024, 025, 026, 027, 028, 029, 030, 031, 032, 033, 044, 045, 046, 080, 081, 082, 083, 084, 085, 086, 087, 088, 089 |
| S3 | 011, 017, 034, 035, 036, 037, 038, 039, 040, 041, 042, 043, 047, 048, 049, 050, 051, 052, 053, 090, 091, 092, 093, 094, 095 |
| S4 (al 12-dic) | 061, 062, 063, 064, 066, 067, 068, 070, 071, 072, 073, 074, 075, 077 |
| Pendientes | 054, 065 [VALIDAR], 069, 076 |
| Fuera de alcance | 055, 056, 057, 058, 059, 060 (monetización) |

# Anexo B. Fuentes

- Repositorio: commits, PR #1–#45, ejecuciones de GitHub Actions 1–81.
- `docs/adr/0001-arquitectura.md`, `docs/modelo-de-datos.md`, `docs/prompts/00_context/proceso-a-contexto-v1.md`.
- Especificaciones, tareas y reportes de QA por HU en `docs/HUs/`.
- Informes de seguimiento de los sprints 2 y 3 y matriz de costos del proyecto.
