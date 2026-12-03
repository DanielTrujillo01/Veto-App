import request from 'supertest';
import { ComercioModule } from '../src/modules/comercio/comercio.module';
import { CorreoService } from '../src/modules/identidad/correo.service';
import type { Env } from '../src/config/env';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa } from './utilidades';

const PEDIDO_ID = '55555555-5555-4555-8555-555555555555';
const TIENDA_USUARIO_ID = ALIADO.id;
const PEDIDO = {
  id: PEDIDO_ID,
  estado: 'PENDIENTE',
  tienda_usuario_id: TIENDA_USUARIO_ID,
  tienda_usuario_nombre: 'Administradora Tienda',
  tienda_usuario_correo: 'tienda@mail.com',
  tienda_nombre: 'Tienda Veto',
};
const RUTA = `/api/pedidos/${PEDIDO_ID}/cancelacion`;

function preparar(estado = 'PENDIENTE', propietario = TUTOR.id, actualizar = true, actor = TUTOR) {
  const filas: { sql: string; valores: unknown[] }[] = [];
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM pedido p') && sql.includes('FOR UPDATE OF p')) {
      if (propietario !== valores[1]) return { rows: [] };
      return { rows: [{ ...PEDIDO, estado }] };
    }
    if (sql.includes('UPDATE pedido') && sql.includes("estado IN ('PENDIENTE', 'CONFIRMADO')")) {
      filas.push({ sql, valores });
      return { rows: actualizar ? [{ id: PEDIDO_ID, estado: 'CANCELADO' }] : [] };
    }
    if (sql.includes('AS evento_id') && sql.includes('FROM historial_estado')) {
      return { rows: [{ evento_id: '92' }] };
    }
    if (sql.includes('INSERT INTO notificacion')) {
      filas.push({ sql, valores });
    }
    return undefined;
  }, actor);
  return { db, consultas, filas };
}

describe('HU-049 · cancelar pedido propio', () => {
  let enviarAviso: jest.SpyInstance;

  beforeEach(() => {
    enviarAviso = jest
      .spyOn(CorreoService.prototype, 'enviarAvisoPedidoCancelado')
      .mockResolvedValue(undefined);
  });

  afterEach(() => enviarAviso.mockRestore());

  it.each(['PENDIENTE', 'CONFIRMADO'])(
    'cancela pedidos en estado %s y avisa a la tienda',
    async (estado) => {
      const { db, consultas, filas } = preparar(estado);
      const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

      const respuesta = await request(app.getHttpServer())
        .patch(RUTA)
        .set('Cookie', COOKIE)
        .expect(200);

      expect(respuesta.body).toEqual({ id: PEDIDO_ID, estado: 'CANCELADO' });
      const bloqueo = consultas.find((consulta) => consulta.sql.includes('FOR UPDATE OF p'));
      expect(bloqueo?.valores).toEqual([PEDIDO_ID, TUTOR.id]);
      expect(bloqueo?.usuarioTx).toBe(TUTOR.id);
      const actualizacion = filas.find((fila) => fila.sql.includes('UPDATE pedido'));
      expect(actualizacion?.sql).toContain("estado IN ('PENDIENTE', 'CONFIRMADO')");
      expect(actualizacion?.valores).toEqual([PEDIDO_ID, TUTOR.id]);
      const notificacion = filas.find((fila) => fila.sql.includes('INSERT INTO notificacion'));
      expect(notificacion?.valores).toEqual([
        TIENDA_USUARIO_ID,
        'PEDIDO_CANCELADO',
        `El pedido ${PEDIDO_ID} fue cancelado por el tutor.`,
        PEDIDO_ID,
        'historial_estado:92',
      ]);
      expect(enviarAviso).toHaveBeenCalledWith(
        'tienda@mail.com',
        'Administradora Tienda',
        PEDIDO_ID,
        'Tienda Veto',
      );
      await app.close();
    },
  );

  it.each(['DESPACHADO', 'ENTREGADO', 'CANCELADO'])(
    'rechaza el estado no cancelable %s con su causa y no modifica el pedido',
    async (estado) => {
      const { db, filas } = preparar(estado);
      const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

      const respuesta = await request(app.getHttpServer())
        .patch(RUTA)
        .set('Cookie', COOKIE)
        .expect(409);

      expect(respuesta.body.estadoActual).toBe(estado);
      expect(respuesta.body.causa).toBeTruthy();
      expect(filas).toHaveLength(0);
      await app.close();
    },
  );

  it('no revela pedidos ajenos ni intenta cancelarlos', async () => {
    const { db, consultas, filas } = preparar('PENDIENTE', ALIADO.id);
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    await request(app.getHttpServer()).patch(RUTA).set('Cookie', COOKIE).expect(404);
    expect(consultas.some((consulta) => consulta.sql.includes('FOR UPDATE OF p'))).toBe(true);
    expect(filas).toHaveLength(0);
    await app.close();
  });

  it('rechaza cambios concurrentes de estado si la actualización condicional no afecta filas', async () => {
    const { db, filas } = preparar('CONFIRMADO', TUTOR.id, false);
    const app = await crearApp([ComercioModule], db, {}, { horaLocal: false });

    const respuesta = await request(app.getHttpServer())
      .patch(RUTA)
      .set('Cookie', COOKIE)
      .expect(409);

    expect(respuesta.body.codigo).toBe('PEDIDO_NO_CANCELABLE');
    expect(respuesta.body.causa).toContain('cambió');
    expect(filas).toHaveLength(1);
    await app.close();
  });

  it('valida sesión, rol y UUID', async () => {
    const appTutor = await crearApp([ComercioModule], preparar().db, {}, { horaLocal: false });
    await request(appTutor.getHttpServer()).patch(RUTA).expect(401);
    await appTutor.close();

    const appAliado = await crearApp(
      [ComercioModule],
      preparar('PENDIENTE', TUTOR.id, true, ALIADO).db,
      {},
      { horaLocal: false },
    );
    await request(appAliado.getHttpServer()).patch(RUTA).set('Cookie', COOKIE).expect(403);
    await appAliado.close();

    const appUuid = await crearApp([ComercioModule], preparar().db, {}, { horaLocal: false });
    await request(appUuid.getHttpServer())
      .patch('/api/pedidos/no-es-uuid/cancelacion')
      .set('Cookie', COOKIE)
      .expect(400);
    await appUuid.close();
  });
});

describe('CorreoService · aviso de pedido cancelado', () => {
  it('envía el correo al administrador de la tienda con la referencia del pedido', async () => {
    const correo = new CorreoService({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://prueba',
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
      SMTP_HOST: 'localhost',
      SMTP_PORT: 1025,
      SMTP_SECURE: false,
      SMTP_USER: 'usuario',
      SMTP_PASSWORD: 'secreto',
      MAIL_FROM: 'Veto <no-reply@veto.local>',
    } as Env);
    const transporte = { sendMail: jest.fn().mockResolvedValue(undefined) };
    Object.defineProperty(correo, 'transporte', { value: transporte });

    await correo.enviarAvisoPedidoCancelado(
      'tienda@mail.com',
      'Administradora Tienda',
      PEDIDO_ID,
      'Tienda Veto',
    );

    expect(transporte.sendMail).toHaveBeenCalledWith({
      from: 'Veto <no-reply@veto.local>',
      to: 'tienda@mail.com',
      subject: 'Pedido cancelado en Veto',
      text: expect.stringContaining(`pedido ${PEDIDO_ID} de Tienda Veto fue cancelado`),
    });
  });
});
