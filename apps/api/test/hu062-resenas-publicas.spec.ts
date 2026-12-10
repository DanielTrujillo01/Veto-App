import request from 'supertest';
import { ResenasModule } from '../src/modules/resenas/resenas.module';
import {
  ALIADO,
  COOKIE,
  TUTOR,
  crearApp,
  crearBdFalsa,
  type Manejador,
  type UsuarioPrueba,
} from './utilidades';

const ALIADO_CLINICA = '44444444-4444-4444-8444-444444444444';
const ALIADO_TIENDA = '55555555-5555-4555-8555-555555555555';
const ALIADO_VET = '66666666-6666-4666-8666-666666666666';
const ALIADO_FUNDACION = '77777777-7777-4777-8777-777777777777';
const ALIADO_INACTIVO = '88888888-8888-4888-8888-888888888888';
const RUTA = (aliadoId: string) => `/api/aliados/${aliadoId}/resenas`;

type AliadoFixture = { id: string; tipo: string; estado: string };
type ResenaFixture = {
  id: string;
  aliado_id: string;
  tutor_nombre: string;
  calificacion: number;
  comentario: string | null;
  moderacion: string;
  creada_en: Date;
};

function escenario(
  opciones: {
    aliados?: AliadoFixture[];
    resenas?: ResenaFixture[];
    usuario?: UsuarioPrueba | null;
  } = {},
) {
  const aliados = opciones.aliados ?? [
    { id: ALIADO_CLINICA, tipo: 'CLINICA', estado: 'ACTIVO' },
    { id: ALIADO_TIENDA, tipo: 'TIENDA', estado: 'ACTIVO' },
    { id: ALIADO_VET, tipo: 'VET_INDEPENDIENTE', estado: 'ACTIVO' },
    { id: ALIADO_FUNDACION, tipo: 'FUNDACION', estado: 'ACTIVO' },
    { id: ALIADO_INACTIVO, tipo: 'CLINICA', estado: 'SUSPENDIDO' },
  ];
  const resenas = opciones.resenas ?? [];
  const consultasPublicas: { sql: string; valores: unknown[] }[] = [];
  const manejarSql: Manejador = (sql, valores) => {
    if (!sql.includes('WITH aliado_visible AS')) return undefined;
    consultasPublicas.push({ sql, valores });

    const aliadoId = String(valores[0]);
    const aliado = aliados.find(
      (fila) => fila.id === aliadoId && fila.estado === 'ACTIVO' && fila.tipo !== 'FUNDACION',
    );
    if (!aliado) return { rows: [] };

    const publicadas = resenas
      .filter((resena) => resena.aliado_id === aliadoId && resena.moderacion === 'PUBLICADO')
      .sort((a, b) => b.creada_en.getTime() - a.creada_en.getTime() || b.id.localeCompare(a.id));
    const cantidad = publicadas.length;
    const promedio = cantidad
      ? Math.round(
          (publicadas.reduce((total, resena) => total + resena.calificacion, 0) / cantidad) * 10,
        ) / 10
      : null;
    const filas = publicadas.length ? publicadas : [null];
    return {
      rows: filas.map((resena) => ({
        aliado_id: aliado.id,
        cantidad,
        promedio,
        resena_id: resena?.id ?? null,
        tutor_nombre: resena?.tutor_nombre ?? null,
        calificacion: resena?.calificacion ?? null,
        comentario: resena?.comentario ?? null,
        creada_en: resena?.creada_en ?? null,
      })),
    };
  };

  const { db, consultas } = crearBdFalsa(manejarSql, opciones.usuario ?? TUTOR);
  return { db, consultas, consultasPublicas, aliados, resenas };
}

function resenaFixture(datos: Partial<ResenaFixture> & Pick<ResenaFixture, 'id' | 'aliado_id'>) {
  return {
    tutor_nombre: 'Ana García',
    calificacion: 5,
    comentario: 'Muy buena atención.',
    moderacion: 'PUBLICADO',
    creada_en: new Date('2026-10-01T15:00:00.000Z'),
    ...datos,
  };
}

describe('HU-062 · consulta pública de reseñas de aliados', () => {
  it('aísla las reseñas por aliado y calcula lista, conteo y promedio solo con PUBLICADO', async () => {
    const db = escenario({
      resenas: [
        resenaFixture({
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          aliado_id: ALIADO_CLINICA,
          tutor_nombre: 'Camila Rojas',
          calificacion: 5,
          comentario: 'La atención fue excelente.',
          creada_en: new Date('2026-10-02T15:00:00.000Z'),
        }),
        resenaFixture({
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          aliado_id: ALIADO_CLINICA,
          tutor_nombre: 'Juan Pérez',
          calificacion: 4,
          moderacion: 'PUBLICADO',
          creada_en: new Date('2026-10-01T15:00:00.000Z'),
        }),
        resenaFixture({
          id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          aliado_id: ALIADO_CLINICA,
          tutor_nombre: 'Reseña marcada',
          calificacion: 1,
          moderacion: 'MARCADO',
        }),
        resenaFixture({
          id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          aliado_id: ALIADO_CLINICA,
          tutor_nombre: 'Reseña oculta',
          calificacion: 1,
          moderacion: 'OCULTO',
        }),
        resenaFixture({
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          aliado_id: ALIADO_TIENDA,
          tutor_nombre: 'De otro aliado',
          calificacion: 1,
        }),
      ],
    });
    const app = await crearApp([ResenasModule], db.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA(ALIADO_CLINICA))
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      aliadoId: ALIADO_CLINICA,
      cantidadResenas: 2,
      promedio: 4.5,
      resenas: [
        {
          tutorNombre: 'Camila Rojas',
          calificacion: 5,
          comentario: 'La atención fue excelente.',
          creadaEn: '2026-10-02T15:00:00.000Z',
        },
        {
          tutorNombre: 'Juan Pérez',
          calificacion: 4,
          comentario: 'Muy buena atención.',
          creadaEn: '2026-10-01T15:00:00.000Z',
        },
      ],
    });
    const consulta = db.consultasPublicas[0];
    expect(consulta.valores).toEqual([ALIADO_CLINICA]);
    expect(consulta.sql).toContain("r.moderacion = 'PUBLICADO'");
    expect(consulta.sql).toContain('JOIN aliado_visible a ON a.id = r.aliado_id');
    expect(consulta.sql).toContain('ORDER BY r.creada_en DESC NULLS LAST, r.id DESC');
    await app.close();
  });

  it('permite consultar aliados comparables de tipos distintos', async () => {
    const db = escenario({
      resenas: [
        resenaFixture({ id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', aliado_id: ALIADO_VET }),
      ],
    });
    const app = await crearApp([ResenasModule], db.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA(ALIADO_VET))
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toMatchObject({
      aliadoId: ALIADO_VET,
      cantidadResenas: 1,
      promedio: 5,
      resenas: [{ tutorNombre: 'Ana García' }],
    });
    await app.close();
  });

  it('devuelve conteo cero, promedio null y lista vacía sin reseñas publicadas', async () => {
    const db = escenario({
      resenas: [
        resenaFixture({
          id: '11111111-aaaa-4111-8111-111111111111',
          aliado_id: ALIADO_CLINICA,
          moderacion: 'OCULTO',
        }),
      ],
    });
    const app = await crearApp([ResenasModule], db.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA(ALIADO_CLINICA))
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      aliadoId: ALIADO_CLINICA,
      cantidadResenas: 0,
      promedio: null,
      resenas: [],
    });
    await app.close();
  });

  it('refleja la moderación en una consulta posterior', async () => {
    const resena = resenaFixture({
      id: '22222222-aaaa-4222-8222-222222222222',
      aliado_id: ALIADO_CLINICA,
    });
    const db = escenario({ resenas: [resena] });
    const app = await crearApp([ResenasModule], db.db);

    const primera = await request(app.getHttpServer())
      .get(RUTA(ALIADO_CLINICA))
      .set('Cookie', COOKIE)
      .expect(200);
    expect(primera.body.cantidadResenas).toBe(1);

    resena.moderacion = 'MARCADO';
    const posterior = await request(app.getHttpServer())
      .get(RUTA(ALIADO_CLINICA))
      .set('Cookie', COOKIE)
      .expect(200);
    expect(posterior.body).toMatchObject({ cantidadResenas: 0, promedio: null, resenas: [] });
    await app.close();
  });

  it.each([ALIADO_FUNDACION, ALIADO_INACTIVO, '99999999-9999-4999-8999-999999999999'])(
    'no revela un aliado inexistente o no visible: %s',
    async (aliadoId) => {
      const db = escenario();
      const app = await crearApp([ResenasModule], db.db);

      await request(app.getHttpServer()).get(RUTA(aliadoId)).set('Cookie', COOKIE).expect(404);

      await app.close();
    },
  );

  it('rechaza un UUID inválido y oculta la ruta a usuarios no autorizados', async () => {
    const db = escenario();
    const appTutor = await crearApp([ResenasModule], db.db);
    await request(appTutor.getHttpServer())
      .get(RUTA('no-es-uuid'))
      .set('Cookie', COOKIE)
      .expect(400);
    await appTutor.close();

    const appSinSesion = await crearApp([ResenasModule], escenario({ usuario: null }).db);
    await request(appSinSesion.getHttpServer()).get(RUTA(ALIADO_CLINICA)).expect(401);
    await appSinSesion.close();

    const appAliado = await crearApp([ResenasModule], escenario({ usuario: ALIADO }).db);
    await request(appAliado.getHttpServer())
      .get(RUTA(ALIADO_CLINICA))
      .set('Cookie', COOKIE)
      .expect(403);
    await appAliado.close();
  });
});
