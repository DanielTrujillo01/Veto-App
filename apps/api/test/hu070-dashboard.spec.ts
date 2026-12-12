import request from 'supertest';
import { ReportesModule } from '../src/modules/reportes/reportes.module';
import { COOKIE, TUTOR, crearApp, type UsuarioPrueba } from './utilidades';

const EQUIPO_VETO: UsuarioPrueba = {
  id: 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4',
  nombre: 'Equipo Veto',
  correo: 'admin@veto.co',
  celular: '3006667788',
  rol: 'EQUIPO_VETO',
};
const RUTA = '/api/admin/reportes/dashboard';

function baseDeDatos(
  fila: Record<string, unknown>,
  usuario: UsuarioPrueba = EQUIPO_VETO,
  fallarDashboard = false,
) {
  const consultas: { sql: string; valores: unknown[] }[] = [];
  const db = {
    query: jest.fn(async (sql: string, valores: unknown[] = []) => {
      consultas.push({ sql, valores });
      if (sql.includes('WHERE s.token_hash = $1')) {
        return { rows: usuario ? [usuario] : [], rowCount: usuario ? 1 : 0 };
      }
      if (sql.includes('WITH parametros AS')) {
        if (fallarDashboard) throw new Error('Fallo al consultar dashboard');
        return { rows: [fila], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }),
    withUser: jest.fn(),
    ping: jest.fn(async () => true),
  };
  return { db, consultas };
}

const FILA_CON_DATOS = {
  consultado_en: new Date('2026-02-01T10:00:00.000Z'),
  desde: '2026-01-01',
  hasta: '2026-01-31',
  usuarios_con_sesion: '2',
  actividad_por_rol: [{ rol: 'TUTOR', usuarios: 2 }],
  total_citas: '20',
  citas_finalizadas: '12',
  citas_no_asistio: '2',
  citas_canceladas: '3',
  citas_pendientes: '1',
  citas_agendadas: '2',
  base_rendimiento: '17',
  tasa_finalizacion: '70.59',
  tasa_inasistencia: '11.76',
  tasa_cancelacion: '17.65',
  servicios_mas_solicitados: [{ id: 'servicio-1', nombre: 'Consulta', solicitudes: 12 }],
  fechas_mas_ocupadas: [{ fecha: '2026-01-15', solicitudes: 5 }],
  horas_mas_ocupadas: [{ hora: 10, solicitudes: 7 }],
  servicios_grafico: [{ id: 'servicio-1', categoria: 'Consulta', valor: 12 }],
  fechas_grafico: [{ categoria: '2026-01-15', valor: 20 }],
  horas_grafico: Array.from({ length: 24 }, (_, hora) => ({
    categoria: `${String(hora).padStart(2, '0')}:00`,
    hora,
    valor: hora === 10 ? 20 : 0,
  })),
  estados_grafico: [
    { categoria: 'PENDIENTE', valor: 1 },
    { categoria: 'AGENDADA', valor: 2 },
    { categoria: 'FINALIZADA', valor: 12 },
    { categoria: 'NO_ASISTIO', valor: 2 },
    { categoria: 'CANCELADA', valor: 3 },
  ],
};

const RUTA_PDF = `${RUTA}/pdf`;

describe('HU-070 / HU-075 · dashboard y exportación PDF', () => {
  it('descarga un PDF binario con filtros, periodo y nombre de archivo', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA_PDF)
      .query({ desde: '2026-01-01', hasta: '2026-01-31', estado: 'FINALIZADA' })
      .set('Cookie', COOKIE)
      .buffer(true)
      .parse((res, callback) => {
        const partes: Buffer[] = [];
        res.on('data', (parte: Buffer | Uint8Array) => partes.push(Buffer.from(parte)));
        res.on('end', () => callback(null, Buffer.concat(partes)));
      })
      .expect(200);

    expect(respuesta.headers['content-type']).toContain('application/pdf');
    expect(respuesta.headers['content-disposition']).toBe(
      'attachment; filename="reporte-dashboard.pdf"',
    );
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(Buffer.isBuffer(respuesta.body)).toBe(true);
    expect(respuesta.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(
      escenario.consultas.find((entrada) => entrada.sql.includes('WITH parametros AS'))?.valores,
    ).toEqual(['2026-01-01', '2026-01-31', null, null, null, 'FINALIZADA']);
    await app.close();
  });

  it('responde con error HTTP si falla la consulta para generar el PDF', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS, EQUIPO_VETO, true);
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer()).get(RUTA_PDF).set('Cookie', COOKIE).expect(500);

    await app.close();
  });

  it('devuelve los indicadores y calcula los datos en el periodo solicitado', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .query({ desde: '2026-01-01', hasta: '2026-01-31' })
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toMatchObject({
      periodo: {
        desde: '2026-01-01',
        hasta: '2026-01-31',
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      },
      consultadoEn: '2026-02-01T10:00:00.000Z',
      frecuenciaActualizacionSegundos: 60,
      actividadUsuarios: {
        estado: 'DISPONIBLE',
        usuariosConSesion: 2,
        porRol: [{ rol: 'TUTOR', usuarios: 2 }],
      },
      serviciosMasSolicitados: {
        estado: 'DISPONIBLE',
        elementos: [{ id: 'servicio-1', nombre: 'Consulta', solicitudes: 12 }],
      },
      ocupacion: {
        estado: 'DISPONIBLE',
        fechasMasOcupadas: [{ fecha: '2026-01-15', solicitudes: 5 }],
        horasMasOcupadas: [{ hora: 10, solicitudes: 7 }],
      },
      rendimiento: {
        estado: 'DISPONIBLE',
        totalCitas: 20,
        citasFinalizadas: 12,
        citasNoAsistio: 2,
        citasCanceladas: 3,
        citasPendientes: 1,
        citasAgendadas: 2,
        baseTasas: 17,
        tasaFinalizacion: 70.59,
        tasaInasistencia: 11.76,
        tasaCancelacion: 17.65,
      },
      graficos: {
        estado: 'DISPONIBLE',
        serviciosMasSolicitados: {
          titulo: 'Citas por servicio',
          datos: [{ referenciaId: 'servicio-1', categoria: 'Consulta', valor: 12 }],
        },
        citasPorFecha: {
          titulo: 'Citas por fecha',
          datos: [{ categoria: '2026-01-15', valor: 20 }],
        },
      },
    });

    expect(respuesta.body.actividadUsuarios).toEqual({
      estado: 'DISPONIBLE',
      usuariosConSesion: 2,
      porRol: [{ rol: 'TUTOR', usuarios: 2 }],
    });

    const consulta = escenario.consultas.find((entrada) =>
      entrada.sql.includes('WITH parametros AS'),
    );
    expect(consulta?.valores).toEqual(['2026-01-01', '2026-01-31', null, null, null, null]);
    expect(consulta?.sql).toContain("AT TIME ZONE 'America/Bogota'");
    expect(consulta?.sql).toContain("estado IN ('FINALIZADA', 'NO_ASISTIO', 'CANCELADA')");
    await app.close();
  });

  it('devuelve series etiquetadas para barras con los filtros y periodo seleccionados', async () => {
    const filaGraficos = {
      consultado_en: new Date('2026-02-01T10:00:00.000Z'),
      desde: '2026-01-01',
      hasta: '2026-01-31',
      total_citas: '5',
      citas_finalizadas: '1',
      citas_no_asistio: '1',
      citas_canceladas: '0',
      citas_pendientes: '1',
      citas_agendadas: '2',
      base_rendimiento: '2',
      tasa_finalizacion: '50',
      tasa_inasistencia: '50',
      tasa_cancelacion: '0',
      servicios_mas_solicitados: [],
      fechas_mas_ocupadas: [],
      horas_mas_ocupadas: [],
      servicios_grafico: [{ id: 'servicio-1', categoria: 'Consulta general', valor: 3 }],
      fechas_grafico: [{ categoria: '2026-01-15', valor: 5 }],
      horas_grafico: Array.from({ length: 24 }, (_, hora) => ({
        categoria: `${String(hora).padStart(2, '0')}:00`,
        hora,
        valor: hora === 9 ? 5 : 0,
      })),
      estados_grafico: [
        { categoria: 'PENDIENTE', valor: 1 },
        { categoria: 'AGENDADA', valor: 2 },
        { categoria: 'FINALIZADA', valor: 1 },
        { categoria: 'NO_ASISTIO', valor: 1 },
        { categoria: 'CANCELADA', valor: 0 },
      ],
    };
    const escenario = baseDeDatos(filaGraficos);
    const app = await crearApp([ReportesModule], escenario.db);
    const filtros = {
      desde: '2026-01-01',
      hasta: '2026-01-31',
      servicioId: '11111111-1111-4111-8111-111111111111',
      aliadoId: '22222222-2222-4222-8222-222222222222',
      especieId: '2',
      estado: 'AGENDADA',
    };

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .query(filtros)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toMatchObject({
      periodo: {
        desde: '2026-01-01',
        hasta: '2026-01-31',
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      },
      filtros: {
        servicioId: filtros.servicioId,
        aliadoId: filtros.aliadoId,
        especieId: 2,
        estado: 'AGENDADA',
      },
      graficos: {
        estado: 'DISPONIBLE',
        serviciosMasSolicitados: {
          titulo: 'Citas por servicio',
          datos: [{ referenciaId: 'servicio-1', categoria: 'Consulta general', valor: 3 }],
        },
        citasPorFecha: {
          titulo: 'Citas por fecha',
          datos: [{ categoria: '2026-01-15', valor: 5 }],
        },
        citasPorEstado: {
          titulo: 'Citas por estado',
          datos: [
            { categoria: 'PENDIENTE', valor: 1 },
            { categoria: 'AGENDADA', valor: 2 },
            { categoria: 'FINALIZADA', valor: 1 },
            { categoria: 'NO_ASISTIO', valor: 1 },
            { categoria: 'CANCELADA', valor: 0 },
          ],
        },
      },
    });
    expect(respuesta.body.graficos.citasPorHora.datos).toHaveLength(24);
    expect(respuesta.body.graficos.citasPorHora.datos[9]).toEqual({
      categoria: '09:00',
      hora: 9,
      valor: 5,
    });

    const consulta = escenario.consultas.find((entrada) =>
      entrada.sql.includes('WITH parametros AS'),
    );
    expect(consulta?.valores).toEqual([
      filtros.desde,
      filtros.hasta,
      filtros.servicioId,
      filtros.aliadoId,
      2,
      filtros.estado,
    ]);
    expect(consulta?.sql).toContain('c.servicio_id = p.servicio_id');
    expect(consulta?.sql).toContain('c.aliado_id = p.aliado_id');
    expect(consulta?.sql).toContain('m.especie_id = p.especie_id');
    expect(consulta?.sql).toContain('c.estado = p.estado');
    await app.close();
  });

  it('devuelve las series vacías con estado SIN_DATOS cuando no hay citas filtradas', async () => {
    const sinDatos = {
      ...FILA_CON_DATOS,
      total_citas: '0',
      citas_finalizadas: '0',
      citas_no_asistio: '0',
      citas_canceladas: '0',
      citas_pendientes: '0',
      citas_agendadas: '0',
      base_rendimiento: '0',
      tasa_finalizacion: null,
      tasa_inasistencia: null,
      tasa_cancelacion: null,
      servicios_mas_solicitados: [],
      fechas_mas_ocupadas: [],
      horas_mas_ocupadas: [],
      servicios_grafico: [],
      fechas_grafico: [],
      horas_grafico: [],
      estados_grafico: [],
    };
    const escenario = baseDeDatos(sinDatos);
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body.graficos.estado).toBe('SIN_DATOS');
    expect(respuesta.body.rendimiento.totalCitas).toBeNull();
    expect(respuesta.body.graficos).toEqual({
      estado: 'SIN_DATOS',
      serviciosMasSolicitados: { titulo: 'Citas por servicio', datos: [] },
      citasPorFecha: { titulo: 'Citas por fecha', datos: [] },
      citasPorHora: { titulo: 'Citas por hora', datos: [] },
      citasPorEstado: { titulo: 'Citas por estado', datos: [] },
    });
    await app.close();
  });

  it('combina servicio, aliado, especie y estado en todos los agregados de citas', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);
    const filtros = {
      desde: '2026-01-01',
      hasta: '2026-01-31',
      servicioId: '11111111-1111-4111-8111-111111111111',
      aliadoId: '22222222-2222-4222-8222-222222222222',
      especieId: '2',
      estado: 'PENDIENTE',
    };

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .query(filtros)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body.filtros).toEqual({
      servicioId: filtros.servicioId,
      aliadoId: filtros.aliadoId,
      especieId: 2,
      estado: 'PENDIENTE',
    });
    const consulta = escenario.consultas.find((entrada) =>
      entrada.sql.includes('WITH parametros AS'),
    );
    expect(consulta?.valores).toEqual([
      filtros.desde,
      filtros.hasta,
      filtros.servicioId,
      filtros.aliadoId,
      2,
      filtros.estado,
    ]);
    expect(consulta?.sql).toContain('c.servicio_id = p.servicio_id');
    expect(consulta?.sql).toContain('c.aliado_id = p.aliado_id');
    expect(consulta?.sql).toContain('m.especie_id = p.especie_id');
    expect(consulta?.sql).toContain('c.estado = p.estado');
    await app.close();
  });

  it('restablece todos los filtros opcionales al omitirlos', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body.filtros).toEqual({
      servicioId: null,
      aliadoId: null,
      especieId: null,
      estado: null,
    });
    const consulta = escenario.consultas.find((entrada) =>
      entrada.sql.includes('WITH parametros AS'),
    );
    expect(consulta?.valores).toEqual([null, null, null, null, null, null]);
    await app.close();
  });

  it('marca SIN_DATOS y no presenta métricas de citas como cero', async () => {
    const sinDatos = {
      ...FILA_CON_DATOS,
      total_citas: '0',
      citas_finalizadas: '0',
      citas_no_asistio: '0',
      citas_canceladas: '0',
      citas_pendientes: '0',
      citas_agendadas: '0',
      base_rendimiento: '0',
      tasa_finalizacion: null,
      tasa_inasistencia: null,
      tasa_cancelacion: null,
      servicios_mas_solicitados: [],
      fechas_mas_ocupadas: [],
      horas_mas_ocupadas: [],
      servicios_grafico: [],
      fechas_grafico: [],
      horas_grafico: [],
      estados_grafico: [],
    };
    const escenario = baseDeDatos(sinDatos);
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body.serviciosMasSolicitados).toEqual({ estado: 'SIN_DATOS', elementos: [] });
    expect(respuesta.body.ocupacion).toEqual({
      estado: 'SIN_DATOS',
      fechasMasOcupadas: [],
      horasMasOcupadas: [],
    });
    expect(respuesta.body.rendimiento).toEqual({
      estado: 'SIN_DATOS',
      totalCitas: null,
      citasFinalizadas: null,
      citasNoAsistio: null,
      citasCanceladas: null,
      citasPendientes: null,
      citasAgendadas: null,
      baseTasas: null,
      tasaFinalizacion: null,
      tasaInasistencia: null,
      tasaCancelacion: null,
    });
    expect(respuesta.body.graficos).toEqual({
      estado: 'SIN_DATOS',
      serviciosMasSolicitados: { titulo: 'Citas por servicio', datos: [] },
      citasPorFecha: { titulo: 'Citas por fecha', datos: [] },
      citasPorHora: { titulo: 'Citas por hora', datos: [] },
      citasPorEstado: { titulo: 'Citas por estado', datos: [] },
    });
    await app.close();
  });

  it('rechaza fechas incompletas o inválidas antes de consultar el dashboard', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer())
      .get(RUTA)
      .query({ desde: '2026-01-01' })
      .set('Cookie', COOKIE)
      .expect(400);
    await request(app.getHttpServer())
      .get(RUTA)
      .query({ desde: '2026-02-31', hasta: '2026-03-01' })
      .set('Cookie', COOKIE)
      .expect(400);
    await request(app.getHttpServer())
      .get(RUTA)
      .query({ desde: '2026-03-02', hasta: '2026-03-01' })
      .set('Cookie', COOKIE)
      .expect(400);

    expect(escenario.consultas.some((entrada) => entrada.sql.includes('WITH parametros AS'))).toBe(
      false,
    );
    await app.close();
  });

  it.each([
    { servicioId: 'no-es-uuid' },
    { aliadoId: 'no-es-uuid' },
    { especieId: '0' },
    { especieId: '1.5' },
    { estado: 'EN_REVISION' },
  ])('rechaza filtros inválidos: %o', async (filtros) => {
    const escenario = baseDeDatos(FILA_CON_DATOS);
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer()).get(RUTA).query(filtros).set('Cookie', COOKIE).expect(400);

    expect(escenario.consultas.some((entrada) => entrada.sql.includes('WITH parametros AS'))).toBe(
      false,
    );
    await app.close();
  });

  it('solo permite consultar el dashboard al Equipo Veto', async () => {
    const escenario = baseDeDatos(FILA_CON_DATOS, TUTOR);
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
    expect(escenario.consultas.some((entrada) => entrada.sql.includes('WITH parametros AS'))).toBe(
      false,
    );
    await app.close();
  });
});
