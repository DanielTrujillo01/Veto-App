import request from 'supertest';
import { ReportesModule } from '../src/modules/reportes/reportes.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const RUTA = '/api/aliados/me/reportes/ventas';
const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const OTRO_ALIADO_ID = '55555555-5555-4555-8555-555555555555';
const GRANULARIDAD_API: Record<string, string> = {
  hour: 'HORA',
  day: 'DIA',
  week: 'SEMANA',
  month: 'MES',
};
const PERIODOS_DE_PRUEBA: [Record<string, string>, string, string, string, string, string][] = [
  [
    { periodo: 'DIA', fecha: '2026-12-11' },
    '2026-12-11',
    '2026-12-11',
    '2026-12-10',
    '2026-12-10',
    'hour',
  ],
  [
    { periodo: 'SEMANA', fecha: '2026-12-09' },
    '2026-12-07',
    '2026-12-13',
    '2026-11-30',
    '2026-12-06',
    'day',
  ],
  [
    { periodo: 'MES', anio: '2024', mes: '2' },
    '2024-02-01',
    '2024-02-29',
    '2024-01-01',
    '2024-01-31',
    'day',
  ],
  [
    { periodo: 'RANGO', desde: '2026-12-01', hasta: '2026-12-11' },
    '2026-12-01',
    '2026-12-11',
    '2026-11-20',
    '2026-11-30',
    'day',
  ],
  [
    { periodo: 'RANGO', desde: '2026-01-01', hasta: '2026-03-01' },
    '2026-01-01',
    '2026-03-01',
    '2025-11-02',
    '2025-12-31',
    'week',
  ],
  [
    { periodo: 'RANGO', desde: '2026-01-01', hasta: '2026-12-31' },
    '2026-01-01',
    '2026-12-31',
    '2025-01-01',
    '2025-12-31',
    'month',
  ],
];

const FILA_PRODUCTOS_SERVICIOS = {
  productos_mas_vendidos: [
    { productoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', nombre: 'Alimento', unidadesVendidas: 8 },
  ],
  valor_bruto_entregado: '120000.50',
  unidades_vendidas_totales: '8',
  servicios_mas_solicitados: [
    { servicioId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', nombre: 'Consulta', solicitudes: 4 },
  ],
  valor_bruto_finalizado: '90000.00',
  solicitudes_totales: '4',
  valor_bruto_entregado_anterior: '60000.00',
  unidades_vendidas_anterior: '5',
  valor_bruto_finalizado_anterior: '45000.00',
  solicitudes_anterior: '2',
  serie_temporal: [
    {
      periodo: '2026-12',
      valorBrutoProductos: '120000.50',
      valorBrutoServicios: '90000.00',
      valorBrutoCombinado: '210000.50',
    },
  ],
};

function crearEscenario(
  opciones: {
    usuario?: UsuarioPrueba | null;
    tipoAliado?: string | null;
    fila?: Partial<typeof FILA_PRODUCTOS_SERVICIOS>;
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
        return { rows: [{ ...FILA_PRODUCTOS_SERVICIOS, ...opciones.fila }] };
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
      periodo: { tipo: 'HISTORICO', granularidad: 'MES' },
      tipoAliado: 'TIENDA',
      serieTemporal: [{ periodo: '2026-12', valorBrutoProductos: 120000.5 }],
      productos: {
        masVendidos: FILA_PRODUCTOS_SERVICIOS.productos_mas_vendidos,
        unidadesVendidas: 8,
        valorBrutoEntregado: 120000.5,
      },
    });
    expect(respuesta.body.servicios).toBeUndefined();
    expect(respuesta.body.serieTemporal[0].valorBrutoServicios).toBeUndefined();
    expect(respuesta.body.comparacion).toBeUndefined();
    const consulta = escenario.consultas.find(({ sql }) => sql.includes('WITH parametros AS'));
    expect(consulta?.valores).toEqual([ALIADO_ID, null, null, 'TIENDA', null, null]);
    const consultaSerie = escenario.consultas.find(({ sql }) => sql.includes('generate_series'));
    expect(consultaSerie?.valores).toEqual([ALIADO_ID, null, null, 'TIENDA', 'month']);
    expect(consulta?.sql).toContain('FROM v_ventas_productos ventas');
    expect(consulta?.sql).toContain("ventas.estado = 'ENTREGADO'");
    expect(consulta?.sql).toContain("historial.estado_nuevo = 'ENTREGADO'");
    expect(consulta?.sql).toContain('ORDER BY unidades_vendidas DESC, nombre COLLATE "es-x-icu"');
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
      periodo: { tipo: 'HISTORICO', granularidad: 'MES' },
      tipoAliado: 'VET_INDEPENDIENTE',
      serieTemporal: [{ periodo: '2026-12', valorBrutoServicios: 90000 }],
      servicios: {
        masSolicitados: FILA_PRODUCTOS_SERVICIOS.servicios_mas_solicitados,
        solicitudes: 4,
        valorBrutoFinalizado: 90000,
      },
    });
    expect(respuesta.body.productos).toBeUndefined();
    expect(respuesta.body.serieTemporal[0].valorBrutoProductos).toBeUndefined();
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
      productos: { unidadesVendidas: 8, valorBrutoEntregado: 120000.5 },
      servicios: { solicitudes: 4, valorBrutoFinalizado: 90000 },
      valorBrutoCombinado: 210000.5,
      serieTemporal: [
        {
          periodo: '2026-12',
          valorBrutoProductos: 120000.5,
          valorBrutoServicios: 90000,
          valorBrutoCombinado: 210000.5,
        },
      ],
    });
    expect(respuesta.body.periodo).toEqual({ tipo: 'HISTORICO', granularidad: 'MES' });
    await app.close();
  });

  it.each(PERIODOS_DE_PRUEBA)(
    'resuelve período, comparación y granularidad para %o',
    async (filtros, desde, hasta, desdeAnterior, hastaAnterior, granularidadSql) => {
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
        granularidad: GRANULARIDAD_API[granularidadSql],
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      });
      expect(respuesta.body.comparacion).toMatchObject({
        periodo: { desde: desdeAnterior, hasta: hastaAnterior },
        productos: { unidadesVendidas: 5, valorBrutoEntregado: 60000 },
        servicios: { solicitudes: 2, valorBrutoFinalizado: 45000 },
        valorBrutoCombinado: 105000,
      });
      expect(
        escenario.consultas.find(({ sql }) => sql.includes('WITH parametros AS'))?.valores,
      ).toEqual([ALIADO_ID, desde, hasta, 'CLINICA', desdeAnterior, hastaAnterior]);
      expect(
        escenario.consultas.find(({ sql }) => sql.includes('generate_series'))?.valores,
      ).toEqual([ALIADO_ID, desde, hasta, 'CLINICA', granularidadSql]);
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

  it('responde 400, sin consultar ventas, si el período o su comparación salen del calendario', async () => {
    const escenario = crearEscenario({ tipoAliado: 'CLINICA' });
    const app = await crearApp([ReportesModule], escenario.db);
    const casos = [
      { periodo: 'MES', anio: '0001', mes: '1' },
      { periodo: 'DIA', fecha: '0001-01-01' },
      { periodo: 'DIA', fecha: '0000-05-05' },
      { periodo: 'SEMANA', fecha: '9999-12-31' },
      { periodo: 'RANGO', desde: '0002-01-01', hasta: '9999-12-31' },
    ];
    for (const filtros of casos) {
      await request(app.getHttpServer()).get(RUTA).query(filtros).set('Cookie', COOKIE).expect(400);
    }
    expect(escenario.consultas.some(({ sql }) => sql.includes('WITH parametros AS'))).toBe(false);
    await request(app.getHttpServer())
      .get(RUTA)
      .query({ periodo: 'DIA', fecha: '9999-12-31' })
      .set('Cookie', COOKIE)
      .expect(200);
    await app.close();
  });

  it('suma los importes de la clínica sin residuos decimales y desempata en español', async () => {
    const escenario = crearEscenario({
      tipoAliado: 'CLINICA',
      fila: {
        valor_bruto_entregado: '10000.10',
        valor_bruto_finalizado: '20000.20',
        valor_bruto_entregado_anterior: '0.10',
        valor_bruto_finalizado_anterior: '0.20',
      },
    });
    const app = await crearApp([ReportesModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .query({ periodo: 'MES', anio: '2026', mes: '11' })
      .set('Cookie', COOKIE)
      .expect(200);
    expect(respuesta.body.valorBrutoCombinado).toBe(30000.3);
    expect(respuesta.body.comparacion.valorBrutoCombinado).toBe(0.3);
    const ventas = escenario.consultas.find(({ sql }) => sql.includes('productos_top AS'));
    expect(ventas?.sql).toContain('nombre COLLATE "es-x-icu"');
    expect(ventas?.sql).not.toContain('nombre COLLATE "C"');
    await app.close();
  });

  it('representa ausencia de datos con listas vacías y ceros, sin ocultar errores', async () => {
    const vacio = {
      productos_mas_vendidos: [],
      valor_bruto_entregado: '0',
      unidades_vendidas_totales: '0',
      servicios_mas_solicitados: [],
      valor_bruto_finalizado: '0',
      solicitudes_totales: '0',
      valor_bruto_entregado_anterior: '0',
      unidades_vendidas_anterior: '0',
      valor_bruto_finalizado_anterior: '0',
      solicitudes_anterior: '0',
      serie_temporal: [],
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
