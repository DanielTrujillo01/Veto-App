import request from 'supertest';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../src/database/database.service';
import { NotificacionesModule } from '../src/modules/notificaciones/notificaciones.module';
import { NotificacionesService } from '../src/modules/notificaciones/notificaciones.service';
import { COOKIE, TUTOR, crearApp, crearBdFalsa } from './utilidades';

const RUTA = '/api/notificaciones';

describe('HU-052 · consultar notificaciones propias', () => {
  it('devuelve los campos acordados y consulta solo la cuenta autenticada', async () => {
    const creadaEn = '2026-11-29T15:00:00.000Z';
    const { db, consultas } = crearBdFalsa((sql) => {
      if (!sql.includes('FROM notificacion')) return undefined;
      return {
        rows: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            tipo: 'CITA_ACEPTADA',
            mensaje: 'Tu cita fue confirmada.',
            referencia_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            creado_en: new Date(creadaEn),
          },
        ],
      };
    });
    const app = await crearApp([NotificacionesModule], db);

    const respuesta = await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      notificaciones: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          tipo: 'CITA_ACEPTADA',
          mensaje: 'Tu cita fue confirmada.',
          referenciaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          creadaEn,
        },
      ],
    });
    const consulta = consultas.find((fila) => fila.sql.includes('FROM notificacion'));
    expect(consulta?.valores).toEqual([TUTOR.id]);
    expect(consulta?.sql).toContain('WHERE usuario_id = $1');
    expect(consulta?.sql).toContain('ORDER BY creado_en DESC');
    expect(consulta?.sql).not.toContain('leida_en');
    await app.close();
  });

  it('devuelve una lista vacía cuando no hay avisos', async () => {
    const { db } = crearBdFalsa((sql) =>
      sql.includes('FROM notificacion') ? { rows: [] } : undefined,
    );
    const app = await crearApp([NotificacionesModule], db);

    await request(app.getHttpServer())
      .get(RUTA)
      .set('Cookie', COOKIE)
      .expect(200, { notificaciones: [] });

    await app.close();
  });

  it('requiere una sesión autenticada', async () => {
    const { db, consultas } = crearBdFalsa(() => undefined, null);
    const app = await crearApp([NotificacionesModule], db);

    await request(app.getHttpServer()).get(RUTA).expect(401);

    expect(consultas.some((fila) => fila.sql.includes('FROM notificacion'))).toBe(false);
    await app.close();
  });

  it('propaga el fallo de consulta como error HTTP', async () => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM notificacion')) throw new Error('falló la consulta');
      return undefined;
    });
    const app = await crearApp([NotificacionesModule], db);

    await request(app.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(500);

    await app.close();
  });
});

describe('HU-052 · idempotencia de notificaciones', () => {
  it('no inserta dos veces para el mismo evento y destinatario', async () => {
    const inserciones = new Set<string>();
    let eventoId = '42';
    const consultas = jest.fn(async (sql: string, valores: unknown[] = []) => {
      if (sql.includes('AS evento_id')) return { rows: [{ evento_id: eventoId }], rowCount: 1 };
      if (sql.includes('INSERT INTO notificacion')) {
        const clave = `${valores[0]}:${valores[4]}`;
        if (inserciones.has(clave)) return { rows: [], rowCount: 0 };
        inserciones.add(clave);
        return { rows: [{ id: 'notificacion' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const client = { query: consultas } as unknown as PoolClient;
    const servicio = new NotificacionesService({} as unknown as DatabaseService);
    const datos = {
      usuarioId: TUTOR.id,
      tipo: 'CITA_ACEPTADA' as const,
      mensaje: 'Tu cita fue confirmada.',
      referenciaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      eventoEntidad: 'cita' as const,
    };

    await expect(servicio.crearSinRomper(client, datos)).resolves.toBe(true);
    await expect(servicio.crearSinRomper(client, datos)).resolves.toBe(true);
    eventoId = '43';
    await expect(servicio.crearSinRomper(client, datos)).resolves.toBe(true);

    expect(inserciones.size).toBe(2);
    const sentenciasInsercion = consultas.mock.calls.filter(([sql]) =>
      sql.includes('INSERT INTO notificacion'),
    );
    expect(sentenciasInsercion).toHaveLength(3);
    expect(sentenciasInsercion[0][0]).toContain(
      'ON CONFLICT (usuario_id, evento_clave) DO NOTHING',
    );
  });
});
