import request from 'supertest';
import { ReportesModule } from '../src/modules/reportes/reportes.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const RUTA = '/api/aliados/me/reportes/citas';
const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const OTRO_ALIADO_ID = '55555555-5555-4555-8555-555555555555';
const CONTEOS = {
  total_citas: 10,
  agendadas: 3,
  finalizadas: 4,
  canceladas: 2,
  inasistencias: 1,
};
const PERIODOS_DE_PRUEBA: [Record<string, string>, string, string][] = [
  [{ periodo: 'DIA', fecha: '2026-12-11' }, '2026-12-11', '2026-12-11'],
  [{ periodo: 'SEMANA', fecha: '2026-12-09' }, '2026-12-07', '2026-12-13'],
  [{ periodo: 'MES', anio: '2024', mes: '2' }, '2024-02-01', '2024-02-29'],
  [{ periodo: 'RANGO', desde: '2026-12-01', hasta: '2026-12-11' }, '2026-12-01', '2026-12-11'],
];

function crearEscenario(
  opciones: {
    usuario?: UsuarioPrueba | null;
    conteos?: typeof CONTEOS;
    errorConsulta?: boolean;
  } = {},
) {
  const consultas: { sql: string; valores: unknown[] }[] = [];
  const { db } = crearBdFalsa(
    (sql, valores) => {
      consultas.push({ sql, valores });
      if (sql.includes('FROM aliado') && sql.includes('WHERE usuario_id = $1')) {
        return {
          rows: [
            {
              id: ALIADO_ID,
              tipo: 'CLINICA',
              nombre: 'Aliado de prueba',
              descripcion: null,
              contacto: null,
              ciudad: null,
              ubicacion: null,
              estado: 'ACTIVO',
              creado_en: new Date('2026-01-01T00:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM v_citas_reporte')) {
        if (opciones.errorConsulta) throw new Error('Fallo de reporte simulado');
        return { rows: [opciones.conteos ?? CONTEOS] };
      }
      return undefined;
    },
    opciones.usuario === undefined ? ALIADO : opciones.usuario,
  );
  return { db, consultas };
}

describe('HU-073 · reporte de citas del aliado', () => {
  it('devuelve el total y los cuatro estados actuales, filtrando por el aliado de la sesión', async () => {
    const escenario = crearEscenario();
    const app = await crearApp([ReportesModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      periodo: { tipo: 'HISTORICO' },
      totalCitas: 10,
      agendadas: 3,
      finalizadas: 4,
      canceladas: 2,
      inasistencias: 1,
    });
    expect(
      respuesta.body.agendadas +
        respuesta.body.finalizadas +
        respuesta.body.canceladas +
        respuesta.body.inasistencias,
    ).toBe(respuesta.body.totalCitas);

    const consulta = escenario.consultas.find(({ sql }) => sql.includes('FROM v_citas_reporte'));
    expect(consulta?.valores).toEqual([ALIADO_ID, null, null]);
    expect(consulta?.sql).toContain('WHERE aliado_id = $1');
    expect(consulta?.sql.replace(/\s+/g, ' ')).toContain(
      "count(*) FILTER ( WHERE estado IN ('AGENDADA', 'FINALIZADA', 'CANCELADA', 'NO_ASISTIO')",
    );
    expect(consulta?.sql).toContain("FILTER (WHERE estado = 'AGENDADA')");
    expect(consulta?.sql).toContain("FILTER (WHERE estado = 'FINALIZADA')");
    expect(consulta?.sql).toContain("FILTER (WHERE estado = 'CANCELADA')");
    expect(consulta?.sql).toContain("FILTER (WHERE estado = 'NO_ASISTIO')");
    expect(consulta?.sql).toContain(
      "inicio >= ($2::date::timestamp AT TIME ZONE 'America/Bogota')",
    );
    expect(consulta?.sql).not.toContain(OTRO_ALIADO_ID);
    await app.close();
  });

  it.each(PERIODOS_DE_PRUEBA)(
    'resuelve el intervalo de calendario y lo pasa a la consulta para %o',
    async (filtros, desde, hasta) => {
      const escenario = crearEscenario();
      const app = await crearApp([ReportesModule], escenario.db);
      const respuesta = await request(app.getHttpServer())
        .get(RUTA)
        .query(filtros)
        .set('Cookie', COOKIE)
        .expect(200);

      expect(respuesta.body.periodo).toMatchObject({
        desde,
        hasta,
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      });
      expect(
        escenario.consultas.find(({ sql }) => sql.includes('FROM v_citas_reporte'))?.valores,
      ).toEqual([ALIADO_ID, desde, hasta]);
      await app.close();
    },
  );

  it('rechaza filtros incompletos, fechas inválidas, rangos invertidos y cualquier aliadoId', async () => {
    const app = await crearApp([ReportesModule], crearEscenario().db);
    const casos = [
      { periodo: 'DIA' },
      { periodo: 'DIA', fecha: '2026-02-30' },
      { periodo: 'MES', anio: '2026', mes: '13' },
      { periodo: 'RANGO', desde: '2026-12-12', hasta: '2026-12-11' },
      { periodo: 'HISTORICO', fecha: '2026-12-11' },
      { aliadoId: OTRO_ALIADO_ID },
    ];
    for (const filtros of casos) {
      await request(app.getHttpServer()).get(RUTA).query(filtros).set('Cookie', COOKIE).expect(400);
    }
    await app.close();
  });

  it('responde 400, sin consultar citas, si el período sale del calendario', async () => {
    const escenario = crearEscenario();
    const app = await crearApp([ReportesModule], escenario.db);
    const casos = [
      { periodo: 'DIA', fecha: '0000-05-05' },
      { periodo: 'SEMANA', fecha: '9999-12-31' },
      { periodo: 'RANGO', desde: '0000-01-01', hasta: '0000-01-02' },
    ];
    for (const filtros of casos) {
      await request(app.getHttpServer()).get(RUTA).query(filtros).set('Cookie', COOKIE).expect(400);
    }
    expect(escenario.consultas.some(({ sql }) => sql.includes('v_citas_reporte'))).toBe(false);
    for (const fecha of ['0001-01-01', '9999-12-31']) {
      await request(app.getHttpServer())
        .get(RUTA)
        .query({ periodo: 'DIA', fecha })
        .set('Cookie', COOKIE)
        .expect(200);
    }
    await app.close();
  });

  it('devuelve ceros ante un período vacío y comunica los fallos de lectura como error', async () => {
    const vacio = {
      total_citas: 0,
      agendadas: 0,
      finalizadas: 0,
      canceladas: 0,
      inasistencias: 0,
    };
    const appVacio = await crearApp([ReportesModule], crearEscenario({ conteos: vacio }).db);
    const respuesta = await request(appVacio.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toMatchObject({
      totalCitas: 0,
      agendadas: 0,
      finalizadas: 0,
      canceladas: 0,
      inasistencias: 0,
    });
    await appVacio.close();

    const appError = await crearApp([ReportesModule], crearEscenario({ errorConsulta: true }).db);
    await request(appError.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(500);
    await appError.close();
  });

  it('requiere sesión, rol ALIADO y una entidad asociada a la cuenta', async () => {
    const appSinSesion = await crearApp([ReportesModule], crearEscenario({ usuario: null }).db);
    await request(appSinSesion.getHttpServer()).get(RUTA).expect(401);
    await appSinSesion.close();

    const appTutor = await crearApp([ReportesModule], crearEscenario({ usuario: TUTOR }).db);
    await request(appTutor.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
    await appTutor.close();

    const { db: dbSinAliado } = crearBdFalsa((sql) => {
      if (sql.includes('FROM aliado') && sql.includes('WHERE usuario_id = $1')) return { rows: [] };
      return undefined;
    }, ALIADO);
    const appSinAliado = await crearApp([ReportesModule], dbSinAliado);
    await request(appSinAliado.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(404);
    await appSinAliado.close();
  });
});
