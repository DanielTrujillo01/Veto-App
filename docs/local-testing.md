# Entorno local de Veto

El entorno de Docker Compose usa una base PostgreSQL propia en un volumen local. No lee .env ni copia archivos de entorno a las imágenes. La API apunta explícitamente al servicio db; las migraciones y el seed están restringidos a esa base.

## Arrancar

Desde la raíz del repositorio:

    docker compose up --build -d

Abre la web en http://localhost:3000, Swagger en http://localhost:3001/api/docs y el buzón SMTP local (Mailpit) en http://localhost:8025. Los correos de prueba de la aplicación se capturan allí y no se envían a destinatarios reales.

Para levantar también el prototipo Figma:

    docker compose --profile prototype up --build -d figma

El prototipo está en http://localhost:8443.

## Cuentas locales

Todas las cuentas de demostración usan la contraseña VetoLocal2026!

| Rol                       | Correo                         |
| ------------------------- | ------------------------------ |
| Tutor principal           | tutor@veto.local               |
| Tutor de muestra          | lucia@veto.local               |
| Tutor de muestra          | mateo@veto.local               |
| Administrador de clínica  | clinica@veto.local             |
| Veterinario de clínica    | veterinario@veto.local         |
| Veterinario independiente | vet.independiente@veto.local   |
| Administrador de tienda   | tienda@veto.local              |
| Fundación activa          | fundacion@veto.local           |
| Fundación pendiente       | fundacion.pendiente@veto.local |
| Equipo Veto               | equipo@veto.local              |

Los datos incluyen perfiles y aliados activos, una fundación pendiente para revisión, mascotas demo, clínicas y veterinario independiente con sedes, servicios, horarios semanales, productos, mascotas disponibles para adopción, citas de distintos estados y reseñas publicadas para explorar HU-061/HU-062.

El seed también añade 15 citas finalizadas sin reseña a `tutor@veto.local` para probar creación y edición (HU-061), más 15 tutores de muestra (`hu062.tutor.01@veto.local` a `hu062.tutor.15@veto.local`, con la misma contraseña) con reseñas para la clínica y el veterinario independiente. Cada aliado tiene 11 reseñas `PUBLICADO`, 2 `MARCADO` y 2 `OCULTO`, para verificar que HU-062/HU-063/HU-064 separen lista, conteo y promedio. Para HU-072 se crean 60 productos distintos, 40 pedidos entregados con cantidades variadas para el ranking, 24 pedidos en otros estados y 816 pedidos entregados (ocho por día) entre el 1 de septiembre y el 11 de diciembre de 2026. También hay 816 citas finalizadas para cada uno de los dos aliados que ofrecen servicios, distribuidas entre tres servicios por aliado durante las mismas fechas. Para HU-073 se agregan 12 citas con tres por cada estado del reporte. Estos registros se insertan de forma idempotente y no reemplazan datos existentes.

Desde **Mi panel → Accesos rápidos**, las clínicas y los veterinarios independientes pueden abrir ambos reportes (HU-072 y HU-073); las tiendas tienen acceso al reporte de ventas (HU-072).

Para HU-068, abre **Ayuda** desde el menú superior o el pie de página y entra al formulario público `/ayuda/pqrs`. Se requiere una cuenta autenticada; al enviar una prueba, revisa Mailpit en http://localhost:8025. La ruta anterior `/dev/hu-068` redirige a la página pública. HU-069 no tiene una pantalla de atención en Veto: las respuestas se gestionan desde el buzón compartido; en Docker local, Mailpit solo captura los correos de prueba.

Para HU-063, inicia sesión como `equipo@veto.local`, abre **Equipo Veto → Fundaciones** y elige **Reseñas** en la navegación lateral; la ruta `/dev/hu-063` muestra la misma vista de moderación. Para HU-064, entra al **Mi panel** de una cuenta aliada y selecciona **Reseñas recibidas**; la ruta `/dev/hu-064` muestra las reseñas del aliado de la sesión.

La recuperación de contraseña, HU-051 y HU-095 se pueden probar con Mailpit; no envían correos reales ni requieren credenciales SMTP. Docker configura la API para conectarse al servicio `mailpit` en el puerto `1025`. Esta configuración local es igual en Windows y Linux y no depende del antivirus ni de la salida SMTP a Internet. El inicio con Google requiere credenciales OAuth externas y queda desactivado en este entorno.

## Base de datos

El servicio publica PostgreSQL en localhost:5440 con la base veto. migrate aplica las migraciones y seed inserta datos de demostración antes de iniciar API y web. El seed es idempotente: volver a iniciar Compose no duplica datos ni reinicia registros existentes.

Para ejecutar las pruebas SQL:

    docker compose exec api pnpm db:test

Los tests del workspace pueden ejecutarse dentro del contenedor API:

    docker compose exec api pnpm test
    docker compose exec api pnpm typecheck
    docker compose exec api pnpm build

Para detener el entorno sin eliminar datos:

    docker compose down

El volumen se conserva. El seed no borra datos ni modifica registros ya creados.
