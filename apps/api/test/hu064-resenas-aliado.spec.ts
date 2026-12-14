import request from 'supertest';
import { ResenasModule } from '../src/modules/resenas/resenas.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa } from './utilidades';

const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const OTRO_ALIADO_ID = '55555555-5555-4555-8555-555555555555';
const RUTA = '/api/aliados/me/resenas';

function fixture() {
  const resenas = [
    {
      id: 'a',
      aliado_id: ALIADO_ID,
      tutor_nombre: 'Ana García',
      calificacion: 5,
      comentario: 'Atención excelente y completa.',
      moderacion: 'PUBLICADO',
      creada_en: new Date('2026-10-02T15:00:00.000Z'),
    },
    {
      id: 'b',
      aliado_id: ALIADO_ID,
      tutor_nombre: 'Luis Pérez',
      calificacion: 3,
      comentario: 'Buena atención.',
      moderacion: 'PUBLICADO',
      creada_en: new Date('2026-10-01T15:00:00.000Z'),
    },
    {
      id: 'c',
      aliado_id: ALIADO_ID,
      tutor_nombre: 'Privada',
      calificacion: 1,
      comentario: 'No visible',
      moderacion: 'MARCADO',
      creada_en: new Date('2026-09-30T15:00:00.000Z'),
    },
    {
      id: 'd',
      aliado_id: ALIADO_ID,
      tutor_nombre: 'Oculta',
      calificacion: 1,
      comentario: 'Tampoco visible',
      moderacion: 'OCULTO',
      creada_en: new Date('2026-09-29T15:00:00.000Z'),
    },
    {
      id: 'e',
      aliado_id: OTRO_ALIADO_ID,
      tutor_nombre: 'Otro aliado',
      calificacion: 5,
      comentario: 'Ajena',
      moderacion: 'PUBLICADO',
      creada_en: new Date('2026-09-28T15:00:00.000Z'),
    },
  ];
  const db = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM aliado') && sql.includes('WHERE usuario_id = $1')) {
      return valores[0] === ALIADO.id
        ? {
            rows: [
              {
                id: ALIADO_ID,
                tipo: 'CLINICA',
                nombre: 'Clínica',
                estado: 'ACTIVO',
                creado_en: new Date('2026-01-01'),
              },
            ],
          }
        : { rows: [] };
    }
    if (sql.includes('WITH resumen AS')) {
      const delAliado = resenas.filter((r) => r.aliado_id === valores[0]);
      const publicadas = delAliado
        .filter((r) => r.moderacion === 'PUBLICADO')
        .sort((a, b) => b.creada_en.getTime() - a.creada_en.getTime());
      const promedio = publicadas.length
        ? Math.round(
            (publicadas.reduce((s, r) => s + r.calificacion, 0) / publicadas.length) * 10,
          ) / 10
        : null;
      const filas = publicadas.length ? publicadas : [null];
      return {
        rows: filas.map((r) => ({
          cantidad_total: delAliado.length,
          promedio_publicado: promedio,
          resena_id: r?.id ?? null,
          tutor_nombre: r?.tutor_nombre ?? null,
          calificacion: r?.calificacion ?? null,
          comentario: r?.comentario ?? null,
          creada_en: r?.creada_en ?? null,
        })),
      };
    }
  }, ALIADO);
  return { ...db, resenas };
}

describe('HU-064 · consulta de calificaciones recibidas por aliado', () => {
  it('resuelve el aliado desde la sesión y separa total, promedio y lista publicable', async () => {
    const datos = fixture();
    const app = await crearApp([ResenasModule], datos.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toEqual({
      resumen: { cantidadResenas: 4, promedioPublicado: 4 },
      resenas: [
        {
          tutorNombre: 'Ana García',
          calificacion: 5,
          comentario: 'Atención excelente y completa.',
          creadaEn: '2026-10-02T15:00:00.000Z',
        },
        {
          tutorNombre: 'Luis Pérez',
          calificacion: 3,
          comentario: 'Buena atención.',
          creadaEn: '2026-10-01T15:00:00.000Z',
        },
      ],
    });
    const consultas = datos.consultas;
    expect(
      consultas.find(
        (c) => c.sql.includes('FROM aliado') && c.sql.includes('WHERE usuario_id = $1'),
      )?.valores,
    ).toEqual([ALIADO.id]);
    const lectura = consultas.find((c) => c.sql.includes('WITH resumen AS'));
    expect(lectura?.valores).toEqual([ALIADO_ID]);
    expect(lectura?.sql).toContain("moderacion = 'PUBLICADO'");
    expect(lectura?.sql).toContain(
      'ORDER BY publicadas.creada_en DESC NULLS LAST, publicadas.id DESC',
    );
    expect(JSON.stringify(respuesta.body)).not.toContain('No visible');
    await app.close();
  });

  it('refleja la moderación en la siguiente consulta', async () => {
    const datos = fixture();
    const app = await crearApp([ResenasModule], datos.db);
    await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200)
      .expect(({ body }) =>
        expect(body.resumen).toEqual({ cantidadResenas: 4, promedioPublicado: 4 }),
      );
    datos.resenas[0].moderacion = 'OCULTO';
    await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200)
      .expect(({ body }) =>
        expect(body.resumen).toEqual({ cantidadResenas: 4, promedioPublicado: 3 }),
      );
    await app.close();
  });

  it('devuelve cero, null y lista vacía sin registros, y 404 si no hay aliado asociado', async () => {
    const datos = fixture();
    datos.resenas.splice(0);
    const app = await crearApp([ResenasModule], datos.db);
    await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200)
      .expect({ resumen: { cantidadResenas: 0, promedioPublicado: null }, resenas: [] });
    await app.close();

    const sinAliado = crearBdFalsa(() => undefined, ALIADO);
    const appSinAliado = await crearApp([ResenasModule], sinAliado.db);
    await request(appSinAliado.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(404);
    await appSinAliado.close();
  });

  it('requiere sesión y rol ALIADO', async () => {
    const appSinSesion = await crearApp([ResenasModule], fixture().db);
    await request(appSinSesion.getHttpServer()).get(RUTA).expect(401);
    await appSinSesion.close();
    const appTutor = await crearApp([ResenasModule], crearBdFalsa(() => undefined, TUTOR).db);
    await request(appTutor.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
    await appTutor.close();
  });

  it('propaga un error de consulta como respuesta HTTP 500', async () => {
    const db = crearBdFalsa((sql) => {
      if (sql.includes('FROM aliado') && sql.includes('WHERE usuario_id = $1')) {
        return {
          rows: [
            {
              id: ALIADO_ID,
              tipo: 'CLINICA',
              nombre: 'Clínica',
              estado: 'ACTIVO',
              creado_en: new Date('2026-01-01'),
            },
          ],
        };
      }
      if (sql.includes('WITH resumen AS')) throw new Error('Fallo de consulta simulado');
    }, ALIADO);
    const app = await crearApp([ResenasModule], db.db);
    await request(app.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(500);
    await app.close();
  });
});
