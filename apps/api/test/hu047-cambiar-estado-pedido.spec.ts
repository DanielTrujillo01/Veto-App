import request from 'supertest';
import { ComercioModule } from '../src/modules/comercio/comercio.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa } from './utilidades';

const TIENDA_ID = '44444444-4444-4444-8444-444444444444';
const PEDIDO_ID = '55555555-5555-4555-8555-555555555555';
const RUTA = `/api/aliados/${TIENDA_ID}/pedidos/${PEDIDO_ID}/estado`;

function preparar(
  estado = 'PENDIENTE',
  opciones: {
    propietario?: string;
    aliado?: string | null;
    actor?: typeof ALIADO | typeof TUTOR;
  } = {},
) {
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM aliado a JOIN usuario u')) {
      return opciones.aliado === null
        ? { rows: [] }
        : {
            rows: [
              {
                tipo: 'TIENDA',
                estado: 'ACTIVO',
                usuario_id: opciones.aliado ?? ALIADO.id,
                rol: 'ALIADO',
                estado_cuenta: 'ACTIVA',
              },
            ],
          };
    }
    if (sql.includes('FROM pedido') && sql.includes('FOR UPDATE')) {
      if (opciones.propietario && opciones.propietario !== valores[1]) return { rows: [] };
      return { rows: [{ id: PEDIDO_ID, estado, tutor_id: TUTOR.id }] };
    }
    if (sql.includes('UPDATE pedido') && sql.includes('SET estado = $3')) {
      return { rows: [{ id: PEDIDO_ID, estado: valores[2] }] };
    }
    if (sql.includes('AS evento_id') && sql.includes('FROM historial_estado')) {
      return { rows: [{ evento_id: '91' }] };
    }
    return undefined;
  }, opciones.actor ?? ALIADO);
  return { db, consultas };
}

describe('HU-047 · cambiar estado de pedido de tienda', () => {
  it.each([
    ['PENDIENTE', 'CONFIRMADO'],
    ['CONFIRMADO', 'DESPACHADO'],
    ['DESPACHADO', 'ENTREGADO'],
  ])('permite la transición %s → %s y notifica al tutor', async (estadoActual, estadoNuevo) => {
    const { db, consultas } = preparar(estadoActual);
    const app = await crearApp([ComercioModule], db);

    const respuesta = await request(app.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: estadoNuevo })
      .expect(200);

    expect(respuesta.body).toEqual({ id: PEDIDO_ID, estado: estadoNuevo });
    expect(
      consultas.some(
        (consulta) => consulta.sql.includes('FOR UPDATE') && consulta.valores[0] === PEDIDO_ID,
      ),
    ).toBe(true);
    expect(
      consultas.some(
        (consulta) =>
          consulta.sql.includes('INSERT INTO notificacion') && consulta.valores[0] === TUTOR.id,
      ),
    ).toBe(true);
    const aviso = consultas.find((consulta) => consulta.sql.includes('INSERT INTO notificacion'));
    expect(aviso?.valores[4]).toBe('historial_estado:91');
    expect(aviso?.sql).toContain('ON CONFLICT (usuario_id, evento_clave)');
    await app.close();
  });

  it.each([
    ['PENDIENTE', 'DESPACHADO'],
    ['CONFIRMADO', 'ENTREGADO'],
    ['ENTREGADO', 'CONFIRMADO'],
    ['CANCELADO', 'CONFIRMADO'],
  ])(
    'rechaza la transición %s → %s sin actualizar el pedido',
    async (estadoActual, estadoNuevo) => {
      const { db, consultas } = preparar(estadoActual);
      const app = await crearApp([ComercioModule], db);

      const respuesta = await request(app.getHttpServer())
        .patch(RUTA)
        .set('Cookie', COOKIE)
        .send({ estado: estadoNuevo })
        .expect(409);

      expect(respuesta.body.codigo).toBe('ESTADO_PEDIDO_INVALIDO');
      expect(respuesta.body.estadoActual).toBe(estadoActual);
      expect(consultas.some((consulta) => consulta.sql.includes('UPDATE pedido'))).toBe(false);
      await app.close();
    },
  );

  it('no permite que la tienda cancele y no actualiza el pedido', async () => {
    const { db, consultas } = preparar();
    const app = await crearApp([ComercioModule], db);

    await request(app.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'CANCELADO' })
      .expect(403);

    expect(consultas.some((consulta) => consulta.sql.includes('UPDATE pedido'))).toBe(false);
    await app.close();
  });

  it('devuelve el estado actual sin duplicar actualización ni historial al repetir el mismo estado', async () => {
    const { db, consultas } = preparar('CONFIRMADO');
    const app = await crearApp([ComercioModule], db);

    await request(app.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'CONFIRMADO' })
      .expect(200, { id: PEDIDO_ID, estado: 'CONFIRMADO' });

    expect(consultas.some((consulta) => consulta.sql.includes('UPDATE pedido'))).toBe(false);
    expect(consultas.some((consulta) => consulta.sql.includes('INSERT INTO notificacion'))).toBe(
      false,
    );
    await app.close();
  });

  it('rechaza pedido ajeno, aliado no administrador, rol no aliado, sesión ausente y payload inválido', async () => {
    const ajeno = await crearApp(
      [ComercioModule],
      preparar('PENDIENTE', { propietario: TUTOR.id }).db,
    );
    await request(ajeno.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'CONFIRMADO' })
      .expect(404);
    await ajeno.close();

    const otroAdministrador = await crearApp(
      [ComercioModule],
      preparar('PENDIENTE', { aliado: TUTOR.id }).db,
    );
    await request(otroAdministrador.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'CONFIRMADO' })
      .expect(403);
    await otroAdministrador.close();

    const tutor = await crearApp([ComercioModule], preparar('PENDIENTE', { actor: TUTOR }).db);
    await request(tutor.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'CONFIRMADO' })
      .expect(403);
    await tutor.close();

    const sinSesion = await crearApp([ComercioModule], preparar().db);
    await request(sinSesion.getHttpServer()).patch(RUTA).send({ estado: 'CONFIRMADO' }).expect(401);
    await sinSesion.close();

    const payloadInvalido = await crearApp([ComercioModule], preparar().db);
    await request(payloadInvalido.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .send({ estado: 'NO_VALIDO' })
      .expect(400);
    await payloadInvalido.close();

    const uuidInvalido = await crearApp([ComercioModule], preparar().db);
    await request(uuidInvalido.getHttpServer())
      .patch('/api/aliados/no-es-uuid/pedidos/55555555-5555-4555-8555-555555555555/estado')
      .set('Cookie', COOKIE)
      .send({ estado: 'CONFIRMADO' })
      .expect(400);
    await uuidInvalido.close();
  });
});
