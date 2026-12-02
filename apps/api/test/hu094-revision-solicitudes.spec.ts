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
const SOLICITUD_ID = '99999999-9999-4999-8999-999999999999';
const DECIDIDO_EN = new Date('2026-11-30T15:00:00Z');

function escenario(propietaria = true, estadoInicial = 'EN_REVISION') {
  let estado = estadoInicial;
  let calificacion: number | null = null;
  let motivoDecision: string | null = null;
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM aliado') && sql.includes("tipo = 'FUNDACION'")) {
      return { rows: [{ id: FUNDACION_ID } as Fila] };
    }
    if (sql.includes('FROM solicitud_adopcion s') && sql.includes('WHERE s.id = $1')) {
      expect(valores).toEqual([SOLICITUD_ID, FUNDACION_ID]);
      if (!propietaria) return { rows: [] };
      return {
        rows: [
          {
            id: SOLICITUD_ID,
            mascota_adopcion_id: '88888888-8888-4888-8888-888888888888',
            mascota_nombre: 'Nube',
            estado,
            datos_personales: {
              nombreCompleto: 'Tutora Dos',
              telefono: '3001112233',
              cedula: '123456789',
              direccion: 'Calle 1',
            },
            hogar: { tipoVivienda: 'Casa', esPropia: true },
            experiencia: { haTenidoMascotasAntes: true, tieneMascotasActualmente: false },
            motivacion: 'Quiero ofrecerle un hogar estable.',
            creado_en: new Date('2026-11-28T12:00:00Z'),
            estado_actualizado_en: new Date('2026-11-29T12:00:00Z'),
            calificacion,
            motivo_decision: motivoDecision,
            decidido_por: null,
            decidido_en: null,
          } as Fila,
        ],
      };
    }
    if (sql.includes('SELECT s.estado') && sql.includes('FOR UPDATE OF s')) {
      expect(valores).toEqual([SOLICITUD_ID, FUNDACION_ID]);
      return propietaria ? { rows: [{ estado } as Fila] } : { rows: [] };
    }
    if (sql.includes("SELECT set_config('app.motivo'")) return { rows: [] };
    if (sql.includes('UPDATE solicitud_adopcion') && sql.includes('decidido_por = $5')) {
      const [id, nuevoEstado, nuevaCalificacion, nuevoMotivo, decididoPor] = valores as [
        string,
        string | null,
        number | null,
        string | null,
        string,
      ];
      expect(id).toBe(SOLICITUD_ID);
      estado = nuevoEstado ?? estado;
      calificacion = nuevaCalificacion ?? calificacion;
      motivoDecision = nuevoMotivo ?? motivoDecision;
      return {
        rows: [
          {
            id,
            estado,
            calificacion,
            motivo_decision: motivoDecision,
            decidido_por: decididoPor,
            decidido_en: DECIDIDO_EN,
          } as Fila,
        ],
      };
    }
  }, FUNDACION);
  return { db, consultas, estado: () => estado };
}

const detalleRuta = `/api/adopciones/mis-publicaciones/solicitudes/${SOLICITUD_ID}`;
const decisionRuta = `${detalleRuta}/decision`;

describe('HU-094 · revisar solicitudes de adopción', () => {
  it('recupera todos los pasos del formulario y datos de la revisión', async () => {
    const datos = escenario();
    const app = await crearApp([AdopcionModule], datos.db);
    const respuesta = await request(app.getHttpServer())
      .get(detalleRuta)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toMatchObject({
      id: SOLICITUD_ID,
      mascotaNombre: 'Nube',
      estado: 'EN_REVISION',
      datosPersonales: { nombreCompleto: 'Tutora Dos', cedula: '123456789' },
      hogar: { tipoVivienda: 'Casa', esPropia: true },
      experiencia: { haTenidoMascotasAntes: true, tieneMascotasActualmente: false },
      motivacion: 'Quiero ofrecerle un hogar estable.',
      calificacion: null,
      motivoDecision: null,
      decididoPor: null,
      decididoEn: null,
    });
    await app.close();
  });

  it.each([
    ['ENVIADA', 'EN_REVISION'],
    ['EN_REVISION', 'ENTREVISTA'],
    ['EN_REVISION', 'APROBADA'],
    ['EN_REVISION', 'RECHAZADA'],
    ['ENTREVISTA', 'APROBADA'],
    ['ENTREVISTA', 'RECHAZADA'],
    ['APROBADA', 'ADOPCION_COMPLETADA'],
  ])('permite el cambio de %s a %s y guarda responsable/fecha', async (inicial, siguiente) => {
    const datos = escenario(true, inicial);
    const app = await crearApp([AdopcionModule], datos.db);
    const body = {
      estado: siguiente,
      ...(siguiente === 'RECHAZADA' ? { motivo: 'No cumple los criterios de convivencia.' } : {}),
    };
    const respuesta = await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send(body)
      .expect(200);
    expect(respuesta.body).toMatchObject({
      id: SOLICITUD_ID,
      estado: siguiente,
      decididoPor: FUNDACION.id,
      decididoEn: '2026-11-30T15:00:00.000Z',
    });
    expect(datos.estado()).toBe(siguiente);
    expect(datos.consultas.some(({ sql }) => sql.includes("set_config('app.motivo'"))).toBe(true);
    await app.close();
  });

  it('permite guardar calificación y motivo de cancelación sin salir del flujo válido', async () => {
    const datos = escenario();
    const app = await crearApp([AdopcionModule], datos.db);
    const calificacion = await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send({ calificacion: 5 })
      .expect(200);
    expect(calificacion.body).toMatchObject({ estado: 'EN_REVISION', calificacion: 5 });

    const cancelada = await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send({ estado: 'CANCELADA', motivo: 'La familia desistió del proceso.' })
      .expect(200);
    expect(cancelada.body).toMatchObject({
      estado: 'CANCELADA',
      calificacion: 5,
      motivoDecision: 'La familia desistió del proceso.',
    });
    await app.close();
  });

  it('exige motivo para rechazar/cancelar y rechaza transiciones inválidas sin mutar', async () => {
    const datos = escenario();
    const app = await crearApp([AdopcionModule], datos.db);
    await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send({ estado: 'RECHAZADA' })
      .expect(400);
    const antesDeTransicion = datos.consultas.length;
    await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send({ estado: 'ADOPCION_COMPLETADA' })
      .expect(409);
    expect(datos.estado()).toBe('EN_REVISION');
    expect(datos.consultas.some(({ sql }) => sql.includes('UPDATE solicitud_adopcion'))).toBe(
      false,
    );
    expect(datos.consultas.length).toBeGreaterThan(antesDeTransicion);
    await app.close();
  });

  it('oculta formularios de solicitudes ajenas y bloquea acceso de tutores', async () => {
    const datos = escenario(false);
    const app = await crearApp([AdopcionModule], datos.db);
    await request(app.getHttpServer()).get(detalleRuta).set('Cookie', COOKIE).expect(404);
    await request(app.getHttpServer())
      .patch(decisionRuta)
      .set('Cookie', COOKIE)
      .send({ estado: 'ENTREVISTA' })
      .expect(404);
    await app.close();

    const tutor: UsuarioPrueba = { ...FUNDACION, rol: 'TUTOR' };
    const appTutor = await crearApp([AdopcionModule], crearBdFalsa(() => undefined, tutor).db);
    await request(appTutor.getHttpServer()).get(detalleRuta).set('Cookie', COOKIE).expect(403);
    await appTutor.close();
  });
});
