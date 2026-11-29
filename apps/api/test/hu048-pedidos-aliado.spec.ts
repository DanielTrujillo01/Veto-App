import request from 'supertest';
import { ComercioModule } from '../src/modules/comercio/comercio.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type Fila } from './utilidades';

const TIENDA_ID = '44444444-4444-4444-8444-444444444444';
const PEDIDO_ID = '55555555-5555-4555-8555-555555555555';
const PRODUCTO_ID = '66666666-6666-4666-8666-666666666666';
const CREADO_EN = new Date('2026-11-28T15:00:00.000Z');

const pedido: Fila = {
  id: PEDIDO_ID,
  estado: 'PENDIENTE',
  creado_en: CREADO_EN,
  items: [
    {
      productoId: PRODUCTO_ID,
      producto: 'Alimento para gato',
      precioUnitario: 25000,
      cantidad: 2,
    },
  ],
};

function bd(pedidos: Fila[] = [pedido], dueno = ALIADO.id, usuario = ALIADO) {
  const consultasPedidos: { sql: string; valores: unknown[] }[] = [];
  const { db } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM aliado a JOIN usuario u')) {
      return {
        rows: [
          {
            tipo: 'TIENDA',
            estado: 'ACTIVO',
            usuario_id: dueno,
            rol: 'ALIADO',
            estado_cuenta: 'ACTIVA',
          },
        ],
      };
    }
    if (sql.includes('FROM pedido d')) {
      consultasPedidos.push({ sql, valores });
      return { rows: pedidos };
    }
    return undefined;
  }, usuario);
  return { db, consultasPedidos };
}

const ruta = `/api/aliados/${TIENDA_ID}/pedidos`;

describe('HU-048-II · consultar pedidos propios de la tienda', () => {
  it('lista estado e ítems de los pedidos de la tienda, del más reciente y sin exponer otras tiendas', async () => {
    const { db, consultasPedidos } = bd();
    const app = await crearApp([ComercioModule], db);

    const respuesta = await request(app.getHttpServer())
      .get(ruta)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual([
      {
        id: PEDIDO_ID,
        estado: 'PENDIENTE',
        creadoEn: CREADO_EN.toISOString(),
        items: [
          {
            productoId: PRODUCTO_ID,
            producto: 'Alimento para gato',
            precioUnitario: 25000,
            cantidad: 2,
          },
        ],
      },
    ]);
    expect(consultasPedidos).toHaveLength(1);
    expect(consultasPedidos[0].sql).toContain('WHERE d.aliado_id = $1');
    expect(consultasPedidos[0].sql).toContain('ORDER BY d.creado_en DESC, d.id');
    expect(consultasPedidos[0].valores).toEqual([TIENDA_ID]);
    await app.close();
  });

  it('devuelve una lista vacía cuando la tienda no tiene pedidos', async () => {
    const { db } = bd([]);
    const app = await crearApp([ComercioModule], db);

    await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200, []);
    await app.close();
  });

  it('rechaza a un aliado que no administra la tienda y no consulta pedidos', async () => {
    const { db, consultasPedidos } = bd([pedido], TUTOR.id);
    const app = await crearApp([ComercioModule], db);

    await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(403);
    expect(consultasPedidos).toHaveLength(0);
    await app.close();
  });

  it('requiere rol de aliado, sesión y UUID válido', async () => {
    const appTutor = await crearApp([ComercioModule], bd([pedido], ALIADO.id, TUTOR).db);
    await request(appTutor.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(403);
    await appTutor.close();

    const appSinSesion = await crearApp([ComercioModule], bd().db, {}, { horaLocal: false });
    await request(appSinSesion.getHttpServer()).get(ruta).expect(401);
    await appSinSesion.close();

    const appUuidInvalido = await crearApp([ComercioModule], bd().db);
    await request(appUuidInvalido.getHttpServer())
      .get('/api/aliados/no-es-uuid/pedidos')
      .set('Cookie', COOKIE)
      .expect(400);
    await appUuidInvalido.close();
  });
});
