import request from 'supertest';
import { ComercioModule } from '../src/modules/comercio/comercio.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type Fila } from './utilidades';

const TIENDA_ID = '44444444-4444-4444-8444-444444444444';
const PEDIDO_ID = '55555555-5555-4555-8555-555555555555';
const PRODUCTO_ID = '66666666-6666-4666-8666-666666666666';
const CREADO_EN = new Date('2026-11-28T15:00:00.000Z');
const ITEMS = [
  {
    productoId: PRODUCTO_ID,
    producto: 'Nombre actual del catálogo',
    precioUnitario: 24000,
    cantidad: 2,
  },
];
const PEDIDO_LISTA: Fila = {
  id: PEDIDO_ID,
  estado: 'CONFIRMADO',
  creado_en: CREADO_EN,
  items: ITEMS,
};
const PEDIDO_DETALLE: Fila = {
  id: PEDIDO_ID,
  estado: 'CONFIRMADO',
  total: 48000,
  creado_en: CREADO_EN,
  items: ITEMS,
};
const HISTORIAL: Fila = {
  historial_id: '1',
  estado_anterior: 'PENDIENTE',
  estado_nuevo: 'CONFIRMADO',
  cambiado_en: CREADO_EN,
  cambiado_por: ALIADO.id,
};

function bd(
  opciones: {
    listasTutor?: Fila[];
    detalleTutor?: Fila[];
    detalleTienda?: Fila[];
    historial?: Fila[];
    administradorTienda?: string;
    usuario?: typeof TUTOR | typeof ALIADO;
  } = {},
) {
  const consultas: { sql: string; valores: unknown[] }[] = [];
  const usuario = opciones.usuario ?? TUTOR;
  const { db } = crearBdFalsa((sql, valores) => {
    consultas.push({ sql, valores });
    if (sql.includes('FROM aliado a JOIN usuario u')) {
      return {
        rows: [
          {
            tipo: 'TIENDA',
            estado: 'ACTIVO',
            usuario_id: opciones.administradorTienda ?? ALIADO.id,
            rol: 'ALIADO',
            estado_cuenta: 'ACTIVA',
          },
        ],
      };
    }
    if (sql.includes('FROM pedido d')) {
      if (sql.includes('d.tutor_id')) return { rows: opciones.listasTutor ?? [PEDIDO_LISTA] };
      return { rows: [PEDIDO_LISTA] };
    }
    if (sql.includes('FROM pedido p') && sql.includes('GROUP BY p.id')) {
      const pertenece = sql.includes('p.tutor_id')
        ? valores[1] === TUTOR.id
        : valores[1] === TIENDA_ID;
      if (!pertenece) return { rows: [] };
      return {
        rows: sql.includes('p.tutor_id')
          ? (opciones.detalleTutor ?? [PEDIDO_DETALLE])
          : (opciones.detalleTienda ?? [PEDIDO_DETALLE]),
      };
    }
    if (sql.includes('FROM historial_estado')) {
      return { rows: opciones.historial ?? [HISTORIAL] };
    }
    return undefined;
  }, usuario);
  return { db, consultas };
}

describe('HU-050 · consultas privadas de pedidos', () => {
  it('lista solo los pedidos del tutor con nombre actual, precio histórico y cantidad', async () => {
    const { db, consultas } = bd();
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    const respuesta = await request(app.getHttpServer())
      .get('/api/pedidos')
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual([
      {
        id: PEDIDO_ID,
        estado: 'CONFIRMADO',
        creadoEn: CREADO_EN.toISOString(),
        items: ITEMS,
      },
    ]);
    const consulta = consultas.find((item) => item.sql.includes('FROM pedido d'));
    expect(consulta?.sql).toContain('WHERE d.tutor_id = $1');
    expect(consulta?.sql).toContain('ORDER BY d.creado_en DESC, d.id');
    expect(consulta?.sql).toContain("'producto', p.nombre");
    expect(consulta?.sql).toContain("'precioUnitario', i.precio_unitario::float8");
    expect(consulta?.valores).toEqual([TUTOR.id]);
    await app.close();
  });

  it('devuelve [] si el tutor aún no tiene pedidos', async () => {
    const app = await crearApp(
      [ComercioModule],
      bd({ listasTutor: [] }).db,
      {},
      { horaLocal: false },
    );

    await request(app.getHttpServer()).get('/api/pedidos').set('Cookie', COOKIE).expect(200, []);
    await app.close();
  });

  it('expone detalle e historial al tutor propietario y mantiene ítems vacíos', async () => {
    const pedidoSinItems = [{ ...PEDIDO_DETALLE, items: [] }];
    const { db, consultas } = bd({ detalleTutor: pedidoSinItems });
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    const respuesta = await request(app.getHttpServer())
      .get(`/api/pedidos/${PEDIDO_ID}`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      id: PEDIDO_ID,
      estado: 'CONFIRMADO',
      total: 48000,
      creadoEn: CREADO_EN.toISOString(),
      items: [],
      historial: [
        {
          estadoAnterior: 'PENDIENTE',
          estadoNuevo: 'CONFIRMADO',
          cambiadoEn: CREADO_EN.toISOString(),
          cambiadoPor: ALIADO.id,
        },
      ],
    });
    const detalle = consultas.find((item) => item.sql.includes('GROUP BY p.id'));
    expect(detalle?.sql).toContain('p.tutor_id = $2');
    expect(detalle?.valores).toEqual([PEDIDO_ID, TUTOR.id]);
    await app.close();
  });

  it('no expone al tutor el detalle de un pedido ajeno', async () => {
    const { db, consultas } = bd({ detalleTutor: [] });
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    await request(app.getHttpServer())
      .get(`/api/pedidos/${PEDIDO_ID}`)
      .set('Cookie', COOKIE)
      .expect(404);
    expect(consultas.find((item) => item.sql.includes('GROUP BY p.id'))?.sql).toContain(
      'p.tutor_id = $2',
    );
    await app.close();
  });

  it('consulta el detalle de tienda solo después de validar administrador y asociación', async () => {
    const { db, consultas } = bd({ usuario: ALIADO });
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    const respuesta = await request(app.getHttpServer())
      .get(`/api/aliados/${TIENDA_ID}/pedidos/${PEDIDO_ID}`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      id: PEDIDO_ID,
      estado: 'CONFIRMADO',
      total: 48000,
      creadoEn: CREADO_EN.toISOString(),
      items: ITEMS,
    });
    const detalle = consultas.find((item) => item.sql.includes('GROUP BY p.id'));
    expect(detalle?.sql).toContain('p.aliado_id = $2');
    expect(detalle?.valores).toEqual([PEDIDO_ID, TIENDA_ID]);
    await app.close();
  });

  it('rechaza a un administrador de otra tienda y pedidos no asociados', async () => {
    const otraTienda = await crearApp(
      [ComercioModule],
      bd({ usuario: ALIADO, administradorTienda: TUTOR.id }).db,
      {},
      { horaLocal: false },
    );
    await request(otraTienda.getHttpServer())
      .get(`/api/aliados/${TIENDA_ID}/pedidos/${PEDIDO_ID}`)
      .set('Cookie', COOKIE)
      .expect(403);
    await otraTienda.close();

    const pedidoAjeno = await crearApp(
      [ComercioModule],
      bd({ usuario: ALIADO, detalleTienda: [] }).db,
      {},
      { horaLocal: false },
    );
    await request(pedidoAjeno.getHttpServer())
      .get(`/api/aliados/${TIENDA_ID}/pedidos/${PEDIDO_ID}`)
      .set('Cookie', COOKIE)
      .expect(404);
    await pedidoAjeno.close();
  });
});
