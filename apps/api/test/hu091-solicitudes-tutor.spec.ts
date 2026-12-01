import request from 'supertest';
import { AdopcionModule } from '../src/modules/adopcion/adopcion.module';
import { COOKIE, crearApp, crearBdFalsa, type Fila, type UsuarioPrueba } from './utilidades';

const TUTOR: UsuarioPrueba = {
  id: 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5',
  nombre: 'Tutora Uno',
  correo: 'tutora@mail.com',
  celular: '3005556677',
  rol: 'TUTOR',
};
const SOLICITUD_ID = '99999999-9999-4999-8999-999999999999';

describe('HU-091 · consulta de solicitudes del tutor', () => {
  it('devuelve estado y fechas actuales de las solicitudes propias', async () => {
    let estado = 'EN_REVISION';
    let motivoDecision: string | null = 'Se requiere validar la adaptación del hogar.';
    let estadoActualizado = new Date('2026-11-30T14:00:00Z');
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM solicitud_adopcion s')) {
        expect(sql).toContain('WHERE s.tutor_id = $1');
        expect(valores).toEqual([TUTOR.id]);
        return {
          rows: [
            {
              id: SOLICITUD_ID,
              mascota_adopcion_id: '88888888-8888-4888-8888-888888888888',
              mascota_nombre: 'Nube',
              estado,
              motivo_decision: motivoDecision,
              creado_en: new Date('2026-11-28T12:00:00Z'),
              estado_actualizado_en: estadoActualizado,
            } as Fila,
          ],
        };
      }
    }, TUTOR);
    const app = await crearApp([AdopcionModule], db);

    const primeraConsulta = await request(app.getHttpServer())
      .get('/api/adopciones/mis-solicitudes')
      .set('Cookie', COOKIE)
      .expect(200);
    expect(primeraConsulta.body).toEqual([
      {
        id: SOLICITUD_ID,
        mascotaAdopcionId: '88888888-8888-4888-8888-888888888888',
        mascotaNombre: 'Nube',
        estado: 'EN_REVISION',
        motivoDecision: 'Se requiere validar la adaptación del hogar.',
        creadoEn: '2026-11-28T12:00:00.000Z',
        estadoActualizadoEn: '2026-11-30T14:00:00.000Z',
      },
    ]);

    estado = 'ENTREVISTA';
    motivoDecision = 'La entrevista quedó programada con la familia.';
    estadoActualizado = new Date('2026-11-30T15:00:00Z');
    const trasCambio = await request(app.getHttpServer())
      .get('/api/adopciones/mis-solicitudes')
      .set('Cookie', COOKIE)
      .expect(200);
    expect(trasCambio.body[0]).toMatchObject({
      id: SOLICITUD_ID,
      estado: 'ENTREVISTA',
      motivoDecision: 'La entrevista quedó programada con la familia.',
      estadoActualizadoEn: '2026-11-30T15:00:00.000Z',
    });
    expect(
      consultas.filter((consulta) => consulta.sql.includes('FROM solicitud_adopcion s')),
    ).toHaveLength(2);
    await app.close();
  });

  it('devuelve lista vacía y restringe la ruta a tutores', async () => {
    const tutorApp = await crearApp(
      [AdopcionModule],
      crearBdFalsa(
        (sql) => (sql.includes('FROM solicitud_adopcion s') ? { rows: [] } : undefined),
        TUTOR,
      ).db,
    );
    const vacia = await request(tutorApp.getHttpServer())
      .get('/api/adopciones/mis-solicitudes')
      .set('Cookie', COOKIE)
      .expect(200);
    expect(vacia.body).toEqual([]);
    await tutorApp.close();

    const fundacion: UsuarioPrueba = { ...TUTOR, rol: 'ALIADO' };
    const aliadoApp = await crearApp([AdopcionModule], crearBdFalsa(() => undefined, fundacion).db);
    await request(aliadoApp.getHttpServer())
      .get('/api/adopciones/mis-solicitudes')
      .set('Cookie', COOKIE)
      .expect(403);
    await aliadoApp.close();
  });
});
