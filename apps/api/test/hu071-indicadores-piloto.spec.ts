import request from 'supertest';
import { ReportesModule } from '../src/modules/reportes/reportes.module';
import { COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const EQUIPO_VETO: UsuarioPrueba = {
  id: 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4',
  nombre: 'Equipo Veto',
  correo: 'admin@veto.co',
  celular: '3006667788',
  rol: 'EQUIPO_VETO',
};
const RUTA = '/api/admin/reportes/indicadores-piloto';

function baseDeDatos(usuario: UsuarioPrueba = EQUIPO_VETO) {
  const { db, consultas } = crearBdFalsa((sql) => {
    if (sql.includes('WITH parametros AS')) {
      return {
        rows: [
          {
            aliados_activos: '4',
            citas_agendadas: '7',
            citas_finalizadas: '12',
            tutores_recurrentes: '3',
          },
        ],
      };
    }
    return undefined;
  }, usuario);
  return { db, consultas };
}

describe('HU-071 · indicadores de éxito del piloto', () => {
  it('devuelve los indicadores con el intervalo y fuentes temporales acordados', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([ReportesModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .send({ desde: '2026-01-01', hasta: '2026-01-31' })
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      periodo: {
        desde: '2026-01-01',
        hasta: '2026-01-31',
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      },
      indicadores: {
        aliadosActivos: 4,
        citasAgendadas: 7,
        citasFinalizadas: 12,
        tutoresRecurrentes: 3,
        satisfaccion: {
          disponible: false,
          valor: null,
          razon: 'El indicador de satisfacción no forma parte del contrato vigente de HU-071.',
        },
      },
    });
    const consulta = escenario.consultas.find((entrada) =>
      entrada.sql.includes('WITH parametros AS'),
    );
    expect(consulta?.valores).toEqual(['2026-01-01', '2026-01-31']);
    expect(consulta?.sql).toContain("AT TIME ZONE 'America/Bogota'");
    expect(consulta?.sql).toContain('HAVING count(*) >= 1');
    await app.close();
  });

  it.each([
    { desde: '2026-02-31', hasta: '2026-03-01' },
    { desde: '2026-02-10', hasta: '2026-02-09' },
  ])('rechaza periodos inválidos: %o', async (periodo) => {
    const escenario = baseDeDatos();
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer()).get(RUTA).send(periodo).set('Cookie', COOKIE).expect(400);

    expect(escenario.consultas.some((entrada) => entrada.sql.includes('WITH parametros AS'))).toBe(
      false,
    );
    await app.close();
  });

  it('solo permite consultar los indicadores al Equipo Veto', async () => {
    const escenario = baseDeDatos(TUTOR);
    const app = await crearApp([ReportesModule], escenario.db);

    await request(app.getHttpServer())
      .get(RUTA)
      .send({ desde: '2026-01-01', hasta: '2026-01-31' })
      .set('Cookie', COOKIE)
      .expect(403);

    expect(escenario.consultas.some((entrada) => entrada.sql.includes('WITH parametros AS'))).toBe(
      false,
    );
    await app.close();
  });
});
