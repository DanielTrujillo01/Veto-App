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
const ACTUALIZADO_EN = new Date('2026-11-30T16:00:00Z');

function escenario(estadoInicial = 'EN_REVISION', existe = true) {
  let estado = estadoInicial;
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('SELECT estado FROM solicitud_adopcion') && sql.includes('FOR UPDATE')) {
      expect(valores).toEqual([SOLICITUD_ID, TUTOR.id]);
      return existe ? { rows: [{ estado } as Fila] } : { rows: [] };
    }
    if (sql.includes('UPDATE solicitud_adopcion') && sql.includes("SET estado = 'CANCELADA'")) {
      estado = 'CANCELADA';
      return { rows: [{ id: SOLICITUD_ID, estado } as Fila], rowCount: 1 };
    }
    if (sql.includes('FROM historial_estado') && sql.includes('entidad_id = $1')) {
      return { rows: [{ cambiado_en: ACTUALIZADO_EN } as Fila] };
    }
  }, TUTOR);
  return { db, consultas, estado: () => estado };
}

describe('HU-092 · cancelar solicitud de adopción', () => {
  it.each(['ENVIADA', 'EN_REVISION', 'ENTREVISTA', 'APROBADA'])(
    'permite cancelar una solicitud propia en estado %s y registra fecha/actor',
    async (estado) => {
      const datos = escenario(estado);
      const app = await crearApp([AdopcionModule], datos.db);

      const respuesta = await request(app.getHttpServer())
        .patch(`/api/adopciones/mis-solicitudes/${SOLICITUD_ID}/cancelar`)
        .set('Cookie', COOKIE)
        .expect(200);

      expect(respuesta.body).toEqual({
        id: SOLICITUD_ID,
        estado: 'CANCELADA',
        estadoActualizadoEn: '2026-11-30T16:00:00.000Z',
      });
      expect(datos.estado()).toBe('CANCELADA');
      expect(
        datos.consultas.find((consulta) => consulta.sql.includes("SET estado = 'CANCELADA'"))
          ?.usuarioTx,
      ).toBe(TUTOR.id);
      // Solo cancelar una solicitud aprobada repone la mascota que estaba EN_PROCESO.
      const reposicion = datos.consultas.find((consulta) =>
        consulta.sql.includes('UPDATE mascota_adopcion'),
      );
      if (estado === 'APROBADA') {
        expect(reposicion?.sql).toContain("estado = 'DISPONIBLE'");
        expect(reposicion?.sql).toContain("m.estado = 'EN_PROCESO'");
        expect(reposicion?.sql).toContain("otra.estado IN ('APROBADA', 'ADOPCION_COMPLETADA')");
        expect(reposicion?.valores).toEqual([SOLICITUD_ID]);
        expect(reposicion?.usuarioTx).toBe(TUTOR.id);
      } else {
        expect(reposicion).toBeUndefined();
      }
      await app.close();
    },
  );

  it.each(['RECHAZADA', 'ADOPCION_COMPLETADA', 'CANCELADA'])(
    'conserva la solicitud y explica por qué no se puede cancelar desde %s',
    async (estado) => {
      const datos = escenario(estado);
      const app = await crearApp([AdopcionModule], datos.db);
      const respuesta = await request(app.getHttpServer())
        .patch(`/api/adopciones/mis-solicitudes/${SOLICITUD_ID}/cancelar`)
        .set('Cookie', COOKIE)
        .expect(409);

      expect(respuesta.body.message).toContain(estado);
      expect(datos.estado()).toBe(estado);
      expect(
        datos.consultas.some((consulta) => consulta.sql.includes("SET estado = 'CANCELADA'")),
      ).toBe(false);
      await app.close();
    },
  );

  it('no revela solicitudes ajenas o inexistentes', async () => {
    const datos = escenario('ENVIADA', false);
    const app = await crearApp([AdopcionModule], datos.db);
    await request(app.getHttpServer())
      .patch(`/api/adopciones/mis-solicitudes/${SOLICITUD_ID}/cancelar`)
      .set('Cookie', COOKIE)
      .expect(404);
    expect(datos.estado()).toBe('ENVIADA');
    await app.close();
  });
});
