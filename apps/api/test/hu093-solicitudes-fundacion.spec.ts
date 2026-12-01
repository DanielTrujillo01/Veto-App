import request from 'supertest';
import { AdopcionModule } from '../src/modules/adopcion/adopcion.module';
import { COOKIE, crearApp, crearBdFalsa, type Fila, type UsuarioPrueba } from './utilidades';

const FUNDACION: UsuarioPrueba = {
  id: 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5',
  nombre: 'Fundación Uno',
  correo: 'fundacion@mail.com',
  celular: '3005556677',
  rol: 'ALIADO',
};
const FUNDACION_ID = '77777777-7777-4777-8777-777777777777';
const MASCOTA_ID = '88888888-8888-4888-8888-888888888888';
const SOLICITUD_ID = '99999999-9999-4999-8999-999999999999';
const DATOS_PERSONALES = {
  nombreCompleto: 'Tutora Dos',
  telefono: '3001112233',
  cedula: '123456789',
  direccion: 'Calle 1',
};

function escenario(publicacionPropia = true) {
  let estado = 'EN_REVISION';
  const filas = () =>
    estado
      ? [
          {
            id: SOLICITUD_ID,
            mascota_adopcion_id: MASCOTA_ID,
            mascota_nombre: 'Nube',
            estado,
            datos_personales: DATOS_PERSONALES,
            hogar: { tipoVivienda: 'Casa', permiteMascotas: true },
            experiencia: { haTenidoMascotasAntes: true },
            motivacion: 'Ofrecer un hogar permanente.',
            creado_en: new Date('2026-11-28T12:00:00Z'),
            estado_actualizado_en: new Date('2026-11-30T14:00:00Z'),
          } as Fila,
        ]
      : [];
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM aliado') && sql.includes("tipo = 'FUNDACION'")) {
      expect(valores).toEqual([FUNDACION.id]);
      return { rows: [{ id: FUNDACION_ID } as Fila] };
    }
    if (sql.includes('FROM mascota_adopcion') && sql.includes('fundacion_id = $2')) {
      expect(valores).toEqual([MASCOTA_ID, FUNDACION_ID]);
      return publicacionPropia ? { rows: [{ id: MASCOTA_ID } as Fila] } : { rows: [] };
    }
    if (sql.includes('FROM solicitud_adopcion s')) {
      expect(sql).toContain('WHERE s.mascota_adopcion_id = $1 AND m.fundacion_id = $2');
      expect(valores).toEqual([MASCOTA_ID, FUNDACION_ID]);
      return { rows: filas() };
    }
  }, FUNDACION);
  return { db, consultas, setEstado: (valor: string) => (estado = valor) };
}

describe('HU-093 · solicitudes recibidas por mascota', () => {
  it('devuelve datos de revisión y refleja el estado vigente en cada consulta', async () => {
    const datos = escenario();
    const app = await crearApp([AdopcionModule], datos.db);
    const ruta = `/api/adopciones/mis-publicaciones/${MASCOTA_ID}/solicitudes`;

    const respuesta = await request(app.getHttpServer())
      .get(ruta)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toEqual([
      {
        id: SOLICITUD_ID,
        mascotaAdopcionId: MASCOTA_ID,
        mascotaNombre: 'Nube',
        estado: 'EN_REVISION',
        datosPersonales: DATOS_PERSONALES,
        hogar: { tipoVivienda: 'Casa', permiteMascotas: true },
        experiencia: { haTenidoMascotasAntes: true },
        motivacion: 'Ofrecer un hogar permanente.',
        creadoEn: '2026-11-28T12:00:00.000Z',
        estadoActualizadoEn: '2026-11-30T14:00:00.000Z',
      },
    ]);

    datos.setEstado('ENTREVISTA');
    const actualizada = await request(app.getHttpServer())
      .get(ruta)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(actualizada.body[0].estado).toBe('ENTREVISTA');
    expect(
      datos.consultas.filter(({ sql }) => sql.includes('FROM solicitud_adopcion s')),
    ).toHaveLength(2);
    await app.close();
  });

  it('devuelve una lista vacía si la mascota propia no ha recibido solicitudes', async () => {
    const datos = escenario();
    datos.setEstado('');
    const app = await crearApp([AdopcionModule], datos.db);
    await request(app.getHttpServer())
      .get(`/api/adopciones/mis-publicaciones/${MASCOTA_ID}/solicitudes`)
      .set('Cookie', COOKIE)
      .expect(200)
      .expect([]);
    await app.close();
  });

  it('no revela solicitudes para publicaciones ajenas y restringe el endpoint a fundaciones', async () => {
    const datos = escenario(false);
    const app = await crearApp([AdopcionModule], datos.db);
    await request(app.getHttpServer())
      .get(`/api/adopciones/mis-publicaciones/${MASCOTA_ID}/solicitudes`)
      .set('Cookie', COOKIE)
      .expect(404);
    expect(datos.consultas.some(({ sql }) => sql.includes('FROM solicitud_adopcion s'))).toBe(
      false,
    );
    await app.close();

    const tutor: UsuarioPrueba = { ...FUNDACION, rol: 'TUTOR' };
    const appTutor = await crearApp([AdopcionModule], crearBdFalsa(() => undefined, tutor).db);
    await request(appTutor.getHttpServer())
      .get(`/api/adopciones/mis-publicaciones/${MASCOTA_ID}/solicitudes`)
      .set('Cookie', COOKIE)
      .expect(403);
    await appTutor.close();
  });
});
