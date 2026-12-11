import request from 'supertest';
import { ReportesModule } from '../src/modules/reportes/reportes.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const RUTA = '/api/aliados/me/reportes/ventas';
const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const OTRO_ALIADO_ID = '55555555-5555-4555-8555-555555555555';
const PERIODOS_DE_PRUEBA: [Record<string, string>, string, string][] = [
  [{ periodo: 'DIA', fecha: '2026-12-11' }, '2026-12-11', '2026-12-11'],
  [{ periodo: 'SEMANA', fecha: '2026-12-09' }, '2026-12-07', '2026-12-13'],
  [{ periodo: 'MES', anio: '2024', mes: '2' }, '2024-02-01', '2024-02-29'],
  [{ periodo: 'RANGO', desde: '2026-12-01', hasta: '2026-12-11' }, '2026-12-01', '2026-12-11'],
];

const FILA_PRODUCTOS_SERVICIOS = {
  productos_mas_vendidos: [
    { productoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', nombre: 'Alimento', unidadesVendidas: 8 },
  ],
  valor_bruto_entregado: '120000.50',
  servicios_mas_solicitados: [
    { servicioId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', nombre: 'Consulta', solicitudes: 4 },
  ],
  valor_bruto_finalizado: '90000.00',
};

function crearEscenario(
  opciones: {
    usuario?: UsuarioPrueba | null;
    tipoAliado?: string | null;
    fila?: typeof FILA_PRODUCTOS_SERVICIOS;
    errorConsulta?: boolean;
  } = {},
) {
  const consultas: { sql: string; valores: unknown[] }[] = [];
  const { db } = crearBdFalsa(
    (sql, valores) => {
      consultas.push({ sql, valores });
      if (sql.includes('FROM aliado') && sql.includes('WHERE usuario_id = $1')) {
        if (!opciones.tipoAliado) return { rows: [] };
        return {
          rows: [
            {
              id: ALIADO_ID,
              tipo: opciones.tipoAliado,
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
      if (sql.includes('WITH parametros AS')) {
        if (opciones.errorConsulta) throw new Error('Fallo de reporte simulado');
        return { rows: [opciones.fila ?? FILA_PRODUCTOS_SERVICIOS] };
      }
      return undefined;
    },
    opciones.usuario === undefined ? ALIADO : opciones.usuario,
  );
  return { db, consultas };
}

describe('HU-072 · dashboard de ventas del aliado', () => {
  it('devuelve productos de la tienda y calcula sobre el aliado de la sesión', async () => {
    const escenario = crearEscenario({ tipoAliado: 'TIENDA' });
    const app = await crearApp([ReportesModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      periodo: { tipo: 'HISTORICO' },
      tipoAliado: 'TIENDA',
      productos: {
        masVendidos: FILA_PRODUCTOS_SERVICIOS.productos_mas_vendidos,
        valorBrutoEntregado: 120000.5,
      },
    });
    expect(respuesta.body.servicios).toBeUndefined();
    const consulta = escenario.consultas.find(({ sql }) => sql.includes('WITH parametros AS'));
    expect(consulta?.valores).toEqual([ALIADO_ID, null, null, 'TIENDA']);
    expect(consulta?.sql).toContain('FROM v_ventas_productos ventas');
    expect(consulta?.sql).toContain("ventas.estado = 'ENTREGADO'");
    expect(consulta?.sql).toContain("historial.estado_nuevo = 'ENTREGADO'");
    expect(consulta?.sql).toContain('ORDER BY unidades_vendidas DESC, nombre COLLATE "C"');
    expect(consulta?.sql).not.toContain(OTRO_ALIADO_ID);
    await app.close();
  });

  it('devuelve solo servicios para el veterinario independiente', async () => {
    const escenario = crearEscenario({ tipoAliado: 'VET_INDEPENDIENTE' });
    const app = await crearApp([ReportesModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      periodo: { tipo: 'HISTORICO' },
      tipoAliado: 'VET_INDEPENDIENTE',
      servicios: {
        masSolicitados: FILA_PRODUCTOS_SERVICIOS.servicios_mas_solicitados,
        valorBrutoFinalizado: 90000,
      },
    });
    expect(respuesta.body.productos).toBeUndefined();
    const consulta = escenario.consultas.find(({ sql }) => sql.includes('WITH parametros AS'));
    expect(consulta?.sql).toContain("cita.estado IN ('AGENDADA', 'FINALIZADA', 'NO_ASISTIO')");
    expect(consulta?.sql).toContain("cita.estado = 'FINALIZADA'");
    expect(consulta?.sql).toContain("historial.estado_nuevo = 'FINALIZADA'");
    await app.close();
  });

  it('devuelve bloques separados y suma importes brutos para una clínica', async () => {
    const escenario = crearEscenario({ tipoAliado: 'CLINICA' });
    const app = await crearApp([ReportesModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toMatchObject({
      tipoAliado: 'CLINICA',
      productos: { valorBrutoEntregado: 120000.5 },
      servicios: { valorBrutoFinalizado: 90000 },
      valorBrutoCombinado: 210000.5,
    });
    expect(respuesta.body.periodo).toEqual({ tipo: 'HISTORICO' });
    await app.close();
  });

  it.each(PERIODOS_DE_PRUEBA)(
    'resuelve período y límites locales para %o',
    async (filtros, desde, hasta) => {
      const escenario = crearEscenario({ tipoAliado: 'CLINICA' });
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
        escenario.consultas.find(({ sql }) => sql.includes('WITH parametros AS'))?.valores,
      ).toEqual([ALIADO_ID, desde, hasta, 'CLINICA']);
      await app.close();
    },
  );

  it('rechaza combinaciones inválidas, fechas inexistentes e identificadores de otro aliado', async () => {
    const app = await crearApp([ReportesModule], crearEscenario({ tipoAliado: 'TIENDA' }).db);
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

  it('representa ausencia de datos con listas vacías y ceros, sin ocultar errores', async () => {
    const vacio = {
      productos_mas_vendidos: [],
      valor_bruto_entregado: '0',
      servicios_mas_solicitados: [],
      valor_bruto_finalizado: '0',
    };
    const appVacio = await crearApp(
      [ReportesModule],
      crearEscenario({ tipoAliado: 'CLINICA', fila: vacio }).db,
    );
    const respuesta = await request(appVacio.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body).toMatchObject({
      productos: { masVendidos: [], valorBrutoEntregado: 0 },
      servicios: { masSolicitados: [], valorBrutoFinalizado: 0 },
      valorBrutoCombinado: 0,
    });
    await appVacio.close();

    const appError = await crearApp(
      [ReportesModule],
      crearEscenario({ tipoAliado: 'TIENDA', errorConsulta: true }).db,
    );
    await request(appError.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(500);
    await appError.close();
  });

  it('exige sesión, rol ALIADO y un tipo de entidad incluido', async () => {
    const appSinSesion = await crearApp(
      [ReportesModule],
      crearEscenario({ usuario: null, tipoAliado: 'TIENDA' }).db,
    );
    await request(appSinSesion.getHttpServer()).get(RUTA).expect(401);
    await appSinSesion.close();

    const appTutor = await crearApp(
      [ReportesModule],
      crearEscenario({ usuario: TUTOR, tipoAliado: 'TIENDA' }).db,
    );
    await request(appTutor.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
    await appTutor.close();

    const appSinAliado = await crearApp(
      [ReportesModule],
      crearEscenario({ usuario: ALIADO, tipoAliado: null }).db,
    );
    await request(appSinAliado.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(404);
    await appSinAliado.close();

    const appFundacion = await crearApp(
      [ReportesModule],
      crearEscenario({ usuario: ALIADO, tipoAliado: 'FUNDACION' }).db,
    );
    await request(appFundacion.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
    await appFundacion.close();
  });
});
