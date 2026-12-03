import { Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../src/database/database.service';
import { CitasService } from '../src/modules/citas/citas.service';
import { NotificacionesService } from '../src/modules/notificaciones/notificaciones.service';
import { RecordatoriosService } from '../src/modules/recordatorios/recordatorios.service';

const TUTOR_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const CITA_ID = '33333333-3333-4333-8333-333333333333';
const INICIO = '2026-12-10T18:00:00.123456Z';

describe('HU-053 · programación de recordatorios', () => {
  it('consulta solo citas AGENDADA desde 24 horas antes hasta antes de su inicio', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const citas = new CitasService({ query } as unknown as DatabaseService);

    await citas.listarCitasParaRecordatorio();

    const sql = query.mock.calls[0][0];
    expect(sql).toContain("c.estado = 'AGENDADA'");
    expect(sql).toContain("c.inicio - interval '24 hours' <= now()");
    expect(sql).toContain('c.inicio > now()');
    expect(sql).toContain('a.usuario_id::text AS administrador_id');
    expect(sql).not.toContain('veterinario');
  });

  it('inicia una revisión al arrancar y programa las siguientes cada 15 minutos', async () => {
    const citas = {
      listarCitasParaRecordatorio: jest.fn().mockResolvedValue([]),
    } as unknown as CitasService;
    const db = { withUser: jest.fn() } as unknown as DatabaseService;
    const notificaciones = {} as NotificacionesService;
    const servicio = new RecordatoriosService(db, citas, notificaciones);
    const setIntervalSpy = jest.spyOn(global, 'setInterval');

    servicio.onModuleInit();
    expect(citas.listarCitasParaRecordatorio).toHaveBeenCalledTimes(1);
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 15 * 60 * 1000);

    servicio.onModuleDestroy();
    setIntervalSpy.mockRestore();
    await Promise.resolve();
  });

  it('crea avisos solo para tutor y administrador, sin duplicar si comparten cuenta', async () => {
    const citas = {
      listarCitasParaRecordatorio: jest.fn().mockResolvedValue([
        { cita_id: CITA_ID, tutor_id: TUTOR_ID, administrador_id: ADMIN_ID, inicio: INICIO },
        { cita_id: CITA_ID, tutor_id: TUTOR_ID, administrador_id: TUTOR_ID, inicio: INICIO },
      ]),
      bloquearParaRecordatorio: jest.fn().mockResolvedValue(true),
    } as unknown as CitasService;
    const usuariosTx: string[] = [];
    const db = {
      withUser: jest.fn(async (usuarioId: string, callback: (client: unknown) => Promise<void>) => {
        usuariosTx.push(usuarioId);
        await callback({ query: jest.fn() });
      }),
    } as unknown as DatabaseService;
    const notificaciones = {
      crearRecordatorioCita: jest.fn().mockResolvedValue(undefined),
    } as unknown as NotificacionesService;
    const servicio = new RecordatoriosService(db, citas, notificaciones);

    await servicio.revisar();

    expect(usuariosTx).toEqual([TUTOR_ID, ADMIN_ID, TUTOR_ID]);
    expect(notificaciones.crearRecordatorioCita).toHaveBeenCalledTimes(3);
    expect(
      (notificaciones.crearRecordatorioCita as jest.Mock).mock.calls.map(
        ([, datos]) => datos.usuarioId,
      ),
    ).toEqual([TUTOR_ID, ADMIN_ID, TUTOR_ID]);
    expect((notificaciones.crearRecordatorioCita as jest.Mock).mock.calls[0][1].mensaje).toContain(
      '10 de diciembre de 2026',
    );
  });

  it('registra el error y vuelve a intentar en la siguiente revisión', async () => {
    const citas = {
      listarCitasParaRecordatorio: jest
        .fn()
        .mockResolvedValue([
          { cita_id: CITA_ID, tutor_id: TUTOR_ID, administrador_id: ADMIN_ID, inicio: INICIO },
        ]),
      bloquearParaRecordatorio: jest.fn().mockResolvedValue(true),
    } as unknown as CitasService;
    const db = {
      withUser: jest.fn(async (_usuarioId: string, callback: (client: unknown) => Promise<void>) =>
        callback({ query: jest.fn() }),
      ),
    } as unknown as DatabaseService;
    const notificaciones = {
      crearRecordatorioCita: jest
        .fn()
        .mockRejectedValueOnce(new Error('fallo de inserción'))
        .mockResolvedValue(undefined),
    } as unknown as NotificacionesService;
    const servicio = new RecordatoriosService(db, citas, notificaciones);
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    await servicio.revisar();
    await servicio.revisar();

    expect(notificaciones.crearRecordatorioCita).toHaveBeenCalledTimes(4);
    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('fallo de inserción'));
    errorLogger.mockRestore();
  });
});

describe('HU-053 · validación e idempotencia', () => {
  it('bloquea la cita solo si sigue agendada, con la misma hora y el usuario asociado', async () => {
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [{ existe: true }] }),
    };
    const citas = new CitasService({} as DatabaseService);

    await expect(
      citas.bloquearParaRecordatorio(client as unknown as PoolClient, {
        citaId: CITA_ID,
        inicio: INICIO,
        usuarioId: TUTOR_ID,
      }),
    ).resolves.toBe(true);

    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain("c.estado = 'AGENDADA'");
    expect(sql).toContain('c.inicio = $2::timestamptz');
    expect(sql).toContain('c.inicio > clock_timestamp()');
    expect(sql).toContain('(c.tutor_id = $3 OR a.usuario_id = $3)');
    expect(sql).toContain('FOR SHARE OF c');
    expect(valores).toEqual([CITA_ID, INICIO, TUTOR_ID]);
  });

  it('omite citas canceladas o reprogramadas antes de crear el aviso', async () => {
    const citas = {
      listarCitasParaRecordatorio: jest
        .fn()
        .mockResolvedValue([
          { cita_id: CITA_ID, tutor_id: TUTOR_ID, administrador_id: ADMIN_ID, inicio: INICIO },
        ]),
      bloquearParaRecordatorio: jest.fn().mockResolvedValue(false),
    } as unknown as CitasService;
    const db = {
      withUser: jest.fn(async (_usuarioId: string, callback: (client: unknown) => Promise<void>) =>
        callback({ query: jest.fn() }),
      ),
    } as unknown as DatabaseService;
    const notificaciones = {
      crearRecordatorioCita: jest.fn(),
    } as unknown as NotificacionesService;
    const servicio = new RecordatoriosService(db, citas, notificaciones);

    await servicio.revisar();

    expect(citas.bloquearParaRecordatorio).toHaveBeenCalledTimes(2);
    expect(notificaciones.crearRecordatorioCita).not.toHaveBeenCalled();
  });

  it('usa una clave persistente por cita e inicio vigente', async () => {
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [], rowCount: 1 }),
    };
    const notificaciones = new NotificacionesService({} as DatabaseService);

    await notificaciones.crearRecordatorioCita(client as unknown as PoolClient, {
      usuarioId: TUTOR_ID,
      citaId: CITA_ID,
      inicio: INICIO,
      mensaje: 'Tienes una cita agendada.',
    });

    const [sql, valores] = client.query.mock.calls[0];
    expect(sql).toContain('ON CONFLICT (usuario_id, evento_clave) DO NOTHING');
    expect(valores).toEqual([
      TUTOR_ID,
      'CITA_RECORDATORIO',
      'Tienes una cita agendada.',
      CITA_ID,
      `recordatorio_cita:${CITA_ID}:inicio:${INICIO}`,
    ]);
  });
});
