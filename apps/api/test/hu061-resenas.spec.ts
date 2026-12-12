import request from 'supertest';
import { ResenasModule } from '../src/modules/resenas/resenas.module';
import {
  ALIADO,
  COOKIE,
  TUTOR,
  crearApp,
  crearBdFalsa,
  errorPg,
  type Manejador,
} from './utilidades';

const CITA_ID = '33333333-3333-4333-8333-333333333333';
const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const RUTA = `/api/citas/${CITA_ID}/resenas`;

function escenario(
  opciones: {
    estado?: string;
    existente?: boolean;
    citaPropia?: boolean;
    duplicada?: boolean;
  } = {},
) {
  const estado = opciones.estado ?? 'FINALIZADA';
  let resena: Record<string, unknown> | null = opciones.existente
    ? {
        id: '55555555-5555-4555-8555-555555555555',
        cita_id: CITA_ID,
        aliado_id: ALIADO_ID,
        calificacion: 4,
        comentario: 'Buena atención',
        moderacion: 'PUBLICADO',
        creada_en: new Date('2026-01-01T12:00:00.000Z'),
        actualizada_en: new Date('2026-01-01T12:00:00.000Z'),
      }
    : null;
  const consultas: string[] = [];
  const handler: Manejador = (sql, valores) => {
    consultas.push(sql);
    if (sql.includes('FROM cita c') && sql.includes('LEFT JOIN resena')) {
      if (opciones.citaPropia === false) return { rows: [] };
      const fila = { estado, resena_id: resena?.id ?? null, ...(resena ?? {}) };
      return { rows: [fila] };
    }
    if (sql.includes('FROM cita WHERE id = $1')) {
      if (opciones.citaPropia === false) return { rows: [] };
      return { rows: [{ estado, aliado_id: ALIADO_ID }] };
    }
    if (sql.includes('INSERT INTO resena')) {
      if (opciones.duplicada) throw errorPg('23505', 'resena_cita_id_key');
      const [citaId, tutorId, aliadoId, calificacion, comentario] = valores as [
        string,
        string,
        string,
        number,
        string | null,
      ];
      resena = {
        id: '55555555-5555-4555-8555-555555555555',
        cita_id: citaId,
        tutor_id: tutorId,
        aliado_id: aliadoId,
        calificacion,
        comentario,
        moderacion: 'PUBLICADO',
        creada_en: new Date('2026-01-01T12:00:00.000Z'),
        actualizada_en: new Date('2026-01-01T12:00:00.000Z'),
      };
      return { rows: [resena] };
    }
    if (sql.includes('UPDATE resena')) {
      if (!resena) return { rows: [] };
      const [, , calificacion, comentario] = valores as [string, string, number, string | null];
      resena = { ...resena, calificacion, comentario };
      return { rows: [resena] };
    }
    return { rows: [] };
  };
  return { ...crearBdFalsa(handler, TUTOR), consultas };
}

describe('HU-061 · reseñas de citas', () => {
  it('devuelve elegibilidad y reseña propia sin revelar citas ajenas', async () => {
    const db = escenario({ existente: true });
    const app = await crearApp([ResenasModule], db.db);
    const respuesta = await request(app.getHttpServer())
      .get(`${RUTA}/me`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toMatchObject({
      elegible: true,
      resena: { citaId: CITA_ID, aliadoId: ALIADO_ID, calificacion: 4 },
    });
    expect(db.consultas[0]).toContain('c.tutor_id = $2');
    await app.close();
  });

  it('permite crear una reseña para una cita finalizada con estado PUBLICADO', async () => {
    const db = escenario();
    const app = await crearApp([ResenasModule], db.db);
    const respuesta = await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 5, comentario: 'Excelente atención' })
      .expect(201);
    expect(respuesta.body.resena).toMatchObject({
      citaId: CITA_ID,
      aliadoId: ALIADO_ID,
      calificacion: 5,
      moderacion: 'PUBLICADO',
    });
    await app.close();
  });

  it('rechaza una cita que no está finalizada', async () => {
    const app = await crearApp([ResenasModule], escenario({ estado: 'CANCELADA' }).db);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 3 })
      .expect(409);
    await app.close();
  });

  it('rechaza una reseña duplicada como conflicto de negocio', async () => {
    const app = await crearApp([ResenasModule], escenario({ duplicada: true }).db);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 3 })
      .expect(409);
    await app.close();
  });

  it('rechaza calificación inválida y comentarios mayores a 500 caracteres', async () => {
    const app = await crearApp([ResenasModule], escenario().db);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 6 })
      .expect(400);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 5, comentario: 'x'.repeat(501) })
      .expect(400);
    await app.close();
  });

  it('permite editar su reseña y quitar el comentario enviándolo vacío', async () => {
    const app = await crearApp([ResenasModule], escenario({ existente: true }).db);
    const respuesta = await request(app.getHttpServer())
      .patch(`${RUTA}/me`)
      .set('Cookie', COOKIE)
      .send({ calificacion: 2, comentario: '' })
      .expect(200);
    expect(respuesta.body.resena).toMatchObject({ calificacion: 2, comentario: null });
    await app.close();
  });

  it('trata comentario null como comentario vacío al crear y al editar', async () => {
    const creacion = await crearApp([ResenasModule], escenario().db);
    const creada = await request(creacion.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ calificacion: 4, comentario: null })
      .expect(201);
    expect(creada.body.resena.comentario).toBeNull();
    await creacion.close();

    const edicion = await crearApp([ResenasModule], escenario({ existente: true }).db);
    const editada = await request(edicion.getHttpServer())
      .patch(`${RUTA}/me`)
      .set('Cookie', COOKIE)
      .send({ calificacion: 2, comentario: null })
      .expect(200);
    expect(editada.body.resena.comentario).toBeNull();
    await edicion.close();
  });

  it('no revela citas inexistentes o de otro tutor', async () => {
    const app = await crearApp([ResenasModule], escenario({ citaPropia: false }).db);
    await request(app.getHttpServer()).get(`${RUTA}/me`).set('Cookie', COOKIE).expect(404);
    await app.close();
  });

  it('solo permite operaciones a tutores', async () => {
    const db = crearBdFalsa(() => ({ rows: [] }), ALIADO);
    const app = await crearApp([ResenasModule], db.db);
    await request(app.getHttpServer()).get(`${RUTA}/me`).set('Cookie', COOKIE).expect(403);
    await app.close();
  });
});
