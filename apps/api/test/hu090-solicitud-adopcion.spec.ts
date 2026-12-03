import request from 'supertest';
import { Logger } from '@nestjs/common';
import { CorreoService } from '../src/modules/identidad/correo.service';
import { AdopcionModule } from '../src/modules/adopcion/adopcion.module';
import { COOKIE, crearApp, crearBdFalsa, type Fila, type UsuarioPrueba } from './utilidades';

const TUTOR: UsuarioPrueba = {
  id: 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5',
  nombre: 'Tutora Uno',
  correo: 'tutora@mail.com',
  celular: '3005556677',
  rol: 'TUTOR',
};
const MASCOTA_ID = '88888888-8888-4888-8888-888888888888';
const SOLICITUD_ID = '99999999-9999-4999-8999-999999999999';
const FECHA = new Date('2026-11-30T12:00:00Z');

afterEach(() => jest.restoreAllMocks());

function escenario() {
  let datosPersonales: Record<string, unknown> = {};
  let hogar: Record<string, unknown> = {};
  let experiencia: Record<string, unknown> = {};
  let motivacion: string | null = null;
  let solicitudEnviada = false;
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.trimStart().startsWith('SELECT') && sql.includes("estado = 'DISPONIBLE'")) {
      return { rows: [{ id: MASCOTA_ID }] };
    }
    if (sql.includes('FROM solicitud_adopcion s') && sql.includes('JOIN usuario u')) {
      return {
        rows: [
          {
            tutor_correo: TUTOR.correo,
            tutor_nombre: TUTOR.nombre,
            mascota_nombre: 'Luna',
          },
        ],
      };
    }
    if (sql.includes('FROM solicitud_adopcion') && sql.includes('estado NOT IN')) {
      return { rows: solicitudEnviada ? [{ id: SOLICITUD_ID }] : [] };
    }
    if (sql.trimStart().startsWith('SELECT') && sql.includes('FROM solicitud_adopcion_borrador')) {
      if (!datosPersonales && !hogar && !experiencia && motivacion === null) return { rows: [] };
      if (
        Object.keys(datosPersonales).length === 0 &&
        Object.keys(hogar).length === 0 &&
        Object.keys(experiencia).length === 0 &&
        motivacion === null
      ) {
        return { rows: [] };
      }
      return {
        rows: [
          {
            mascota_adopcion_id: MASCOTA_ID,
            datos_personales: { ...datosPersonales },
            hogar: { ...hogar },
            experiencia: { ...experiencia },
            motivacion,
            actualizado_en: FECHA,
          } as Fila,
        ],
      };
    }
    if (sql.includes('INSERT INTO solicitud_adopcion_borrador')) {
      const value = valores[2];
      if (sql.includes('DO UPDATE SET datos_personales')) {
        datosPersonales = value as Record<string, unknown>;
      }
      if (sql.includes('DO UPDATE SET hogar')) hogar = value as Record<string, unknown>;
      if (sql.includes('DO UPDATE SET experiencia')) experiencia = value as Record<string, unknown>;
      if (sql.includes('DO UPDATE SET motivacion')) {
        motivacion = value as string;
      }
      return {
        rows: [
          {
            mascota_adopcion_id: MASCOTA_ID,
            datos_personales: { ...datosPersonales },
            hogar: { ...hogar },
            experiencia: { ...experiencia },
            motivacion,
            actualizado_en: FECHA,
          } as Fila,
        ],
      };
    }
    if (
      sql.includes('INSERT INTO solicitud_adopcion') &&
      !sql.includes('INSERT INTO solicitud_adopcion_borrador') &&
      sql.includes('RETURNING id, mascota_adopcion_id, estado, creado_en')
    ) {
      if (
        Object.keys(datosPersonales).length &&
        Object.keys(hogar).length &&
        Object.keys(experiencia).length &&
        motivacion
      ) {
        solicitudEnviada = true;
        return {
          rows: [
            {
              id: SOLICITUD_ID,
              mascota_adopcion_id: MASCOTA_ID,
              estado: 'ENVIADA',
              creado_en: FECHA,
            } as Fila,
          ],
        };
      }
      return { rows: [] };
    }
    if (sql.includes('DELETE FROM solicitud_adopcion_borrador')) return { rows: [], rowCount: 1 };
    return { rows: [] };
  }, TUTOR);
  return { db, consultas };
}

describe('HU-090 · formulario de solicitud de adopción por pasos', () => {
  it('valida el orden, conserva pasos al volver atrás y confirma el envío completo', async () => {
    const datos = escenario();
    const correo = jest
      .spyOn(CorreoService.prototype, 'enviarConfirmacionSolicitudAdopcion')
      .mockRejectedValue(new Error('SMTP caído'));
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const app = await crearApp([AdopcionModule], datos.db);
    const ruta = `/api/adopciones/${MASCOTA_ID}/solicitud`;

    await request(app.getHttpServer())
      .put(`${ruta}/pasos/hogar`)
      .set('Cookie', COOKIE)
      .send({
        tipoVivienda: 'Casa',
        esPropia: true,
        permiteMascotas: true,
        tieneJardin: false,
        personasEnCasa: 2,
        alergicosEnCasa: false,
      })
      .expect(400);

    const datosIncompletos = await request(app.getHttpServer())
      .put(`${ruta}/pasos/datos-personales`)
      .set('Cookie', COOKIE)
      .send({ direccion: 'Calle 10 # 5-20' })
      .expect(400);
    expect(datosIncompletos.body.errores).toHaveProperty('cedula');

    const pasoPersonal = await request(app.getHttpServer())
      .put(`${ruta}/pasos/datos-personales`)
      .set('Cookie', COOKIE)
      .send({ direccion: 'Calle 10 # 5-20', cedula: '1023456789' })
      .expect(200);
    expect(pasoPersonal.body.datosPersonales).toMatchObject({
      nombreCompleto: 'Tutora Uno',
      telefono: '3005556677',
      cedula: '1023456789',
      direccion: 'Calle 10 # 5-20',
    });
    await request(app.getHttpServer())
      .put(`${ruta}/pasos/datos-personales`)
      .set('Cookie', COOKIE)
      .send({
        nombreCompleto: 'Nombre actualizado',
        telefono: '3101234567',
        direccion: 'Carrera 20 # 10-30',
      })
      .expect(200);
    await request(app.getHttpServer())
      .put(`${ruta}/pasos/hogar`)
      .set('Cookie', COOKIE)
      .send({
        tipoVivienda: 'Casa',
        esPropia: true,
        permiteMascotas: true,
        tieneJardin: false,
        personasEnCasa: 2,
        alergicosEnCasa: false,
      })
      .expect(200);
    await request(app.getHttpServer())
      .put(`${ruta}/pasos/experiencia`)
      .set('Cookie', COOKIE)
      .send({
        haTenidoMascotasAntes: false,
        tieneMascotasActualmente: false,
        descripcionMascotasActuales: null,
        experienciaConAnimalesEspeciales: null,
      })
      .expect(200);
    await request(app.getHttpServer())
      .put(`${ruta}/pasos/hogar`)
      .set('Cookie', COOKIE)
      .send({
        tipoVivienda: 'Casa con patio',
        esPropia: true,
        permiteMascotas: true,
        tieneJardin: true,
        personasEnCasa: 3,
        alergicosEnCasa: false,
      })
      .expect(200);

    const recuperado = await request(app.getHttpServer())
      .get(ruta)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(recuperado.body).toMatchObject({
      datosPersonales: {
        nombreCompleto: 'Nombre actualizado',
        telefono: '3101234567',
        cedula: '1023456789',
        direccion: 'Carrera 20 # 10-30',
      },
      hogar: { tipoVivienda: 'Casa con patio', tieneJardin: true },
      experiencia: { haTenidoMascotasAntes: false, tieneMascotasActualmente: false },
      siguientePaso: 'motivacion',
    });

    await request(app.getHttpServer())
      .put(`${ruta}/pasos/motivacion`)
      .set('Cookie', COOKIE)
      .send({ motivacion: 'Quiero ofrecerle un hogar permanente y seguro.' })
      .expect(200);
    const listo = await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200);
    expect(listo.body.siguientePaso).toBe('enviar');

    const enviada = await request(app.getHttpServer()).post(ruta).set('Cookie', COOKIE).expect(201);
    expect(enviada.body).toMatchObject({
      id: SOLICITUD_ID,
      mascotaAdopcionId: MASCOTA_ID,
      estado: 'ENVIADA',
    });
    expect(Object.keys(enviada.body).sort()).toEqual(
      ['id', 'mascotaAdopcionId', 'estado', 'creadoEn'].sort(),
    );
    expect(correo).toHaveBeenCalledTimes(1);
    expect(correo).toHaveBeenCalledWith(TUTOR.correo, TUTOR.nombre, 'Luna');
    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('HU-095'));
    const indiceInsercion = datos.consultas.findIndex((consulta) =>
      consulta.sql.includes('RETURNING id, mascota_adopcion_id, estado, creado_en'),
    );
    const indiceDatosCorreo = datos.consultas.findIndex(
      (consulta) =>
        consulta.sql.includes('FROM solicitud_adopcion s') &&
        consulta.sql.includes('JOIN usuario u'),
    );
    expect(indiceDatosCorreo).toBeGreaterThan(indiceInsercion);
    expect(datos.consultas[indiceDatosCorreo].usuarioTx).toBeNull();
    expect(datos.consultas[indiceDatosCorreo].sql).toContain('u.correo AS tutor_correo');
    expect(datos.consultas[indiceDatosCorreo].sql).toContain('s.tutor_id = $2');
    expect(datos.consultas[indiceDatosCorreo].valores).toEqual([SOLICITUD_ID, TUTOR.id]);
    // Un reintento tras enviar (ya no hay borrador) es un duplicado, no un formulario incompleto.
    const reenvio = await request(app.getHttpServer()).post(ruta).set('Cookie', COOKIE).expect(409);
    expect(reenvio.body.message).toContain('solicitud activa');
    expect(correo).toHaveBeenCalledTimes(1);
    const insercionSolicitud = datos.consultas.find(
      (consulta) =>
        consulta.sql.includes('INSERT INTO solicitud_adopcion') &&
        !consulta.sql.includes('INSERT INTO solicitud_adopcion_borrador'),
    )?.sql;
    expect(insercionSolicitud).toContain('datos_personales, hogar, experiencia, motivacion');
    expect(insercionSolicitud).not.toContain('hogar_experiencia');
    expect(
      datos.consultas.some((consulta) =>
        consulta.sql.includes('DELETE FROM solicitud_adopcion_borrador'),
      ),
    ).toBe(true);
    await app.close();
  });

  it('rechaza pasos vacíos y el envío si faltan respuestas', async () => {
    const datos = escenario();
    const app = await crearApp([AdopcionModule], datos.db);
    const ruta = `/api/adopciones/${MASCOTA_ID}/solicitud`;

    await request(app.getHttpServer())
      .put(`${ruta}/pasos/datos-personales`)
      .set('Cookie', COOKIE)
      .send({ direccion: '   ' })
      .expect(400);
    await request(app.getHttpServer()).post(ruta).set('Cookie', COOKIE).expect(400);
    await app.close();
  });
});
