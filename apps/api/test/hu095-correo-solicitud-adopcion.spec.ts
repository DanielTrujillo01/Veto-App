import { Logger } from '@nestjs/common';
import type { Env } from '../src/config/env';
import type { DatabaseService } from '../src/database/database.service';
import type { SolicitudAdopcionCreada } from '@veto/shared';
import { AdopcionRepository } from '../src/modules/adopcion/adopcion.repository';
import { AdopcionService } from '../src/modules/adopcion/adopcion.service';
import { CorreoService } from '../src/modules/identidad/correo.service';

const SMTP_ENV: Env = {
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
};
const TUTOR_ID = 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5';
const MASCOTA_ID = '88888888-8888-4888-8888-888888888888';
const SOLICITUD = {
  id: '99999999-9999-4999-8999-999999999999',
  mascotaAdopcionId: MASCOTA_ID,
  estado: 'ENVIADA',
  creadoEn: '2026-11-30T12:00:00.000Z',
} satisfies SolicitudAdopcionCreada;

function crearCorreo() {
  const correo = new CorreoService(SMTP_ENV);
  const transporte = { sendMail: jest.fn().mockResolvedValue(undefined) };
  Object.defineProperty(correo, 'transporte', { value: transporte });
  return { correo, transporte };
}

describe('CorreoService · HU-095', () => {
  it('confirma en español la recepción y nombra la mascota sin incluir identificadores', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarConfirmacionSolicitudAdopcion('tutora@mail.com', 'Tutora Uno', 'Luna');

    expect(transporte.sendMail).toHaveBeenCalledTimes(1);
    expect(transporte.sendMail).toHaveBeenCalledWith({
      from: SMTP_ENV.MAIL_FROM,
      to: 'tutora@mail.com',
      subject: 'Recibimos tu solicitud de adopción',
      text: [
        'Hola, Tutora Uno.',
        '',
        'Recibimos correctamente tu solicitud de adopción para Luna.',
        'Este correo confirma la recepción de tu solicitud.',
        '',
        'Equipo Veto',
      ].join('\n'),
    });
    expect(transporte.sendMail.mock.calls[0][0].text).not.toContain(TUTOR_ID);
    expect(transporte.sendMail.mock.calls[0][0].text).not.toContain(MASCOTA_ID);
    expect(transporte.sendMail.mock.calls[0][0].text).not.toContain(SOLICITUD.id);
  });

  it('registra el fallo SMTP y no reintenta', async () => {
    const { correo, transporte } = crearCorreo();
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    transporte.sendMail.mockRejectedValue(
      Object.assign(new Error('SMTP error'), { code: 'ECONNECTION' }),
    );

    await expect(
      correo.enviarConfirmacionSolicitudAdopcion('tutora@mail.com', 'Tutora Uno', 'Luna'),
    ).resolves.toBeUndefined();

    expect(transporte.sendMail).toHaveBeenCalledTimes(1);
    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('HU-095'));
    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('ECONNECTION'));
    errorLogger.mockRestore();
  });
});

describe('AdopcionService · HU-095 post-commit', () => {
  it('conserva la solicitud si falla la lectura de datos para el correo después del commit', async () => {
    const orden: string[] = [];
    const client = { query: jest.fn() };
    const database = {
      withUser: jest.fn(
        async (_tutorId: string, callback: (client: unknown) => Promise<unknown>) => {
          const resultado = await callback(client);
          orden.push('commit');
          return resultado;
        },
      ),
    } as unknown as DatabaseService;
    const repository = {
      publicacionDisponible: jest.fn().mockResolvedValue(true),
      tieneSolicitudActiva: jest.fn().mockResolvedValue(false),
      crearSolicitud: jest.fn(async () => {
        orden.push('crear solicitud');
        return SOLICITUD;
      }),
      obtenerDatosCorreoSolicitud: jest.fn(async () => {
        orden.push('preparar correo');
        throw new Error('No se pudieron leer los datos persistidos');
      }),
    } as unknown as AdopcionRepository;
    const correo = { enviarConfirmacionSolicitudAdopcion: jest.fn() } as unknown as CorreoService;
    const servicio = new AdopcionService(database, repository, correo);
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    await expect(servicio.enviarSolicitud(TUTOR_ID, MASCOTA_ID)).resolves.toEqual(SOLICITUD);

    expect(orden).toEqual(['crear solicitud', 'commit', 'preparar correo']);
    expect(correo.enviarConfirmacionSolicitudAdopcion).not.toHaveBeenCalled();
    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('HU-095'));
    errorLogger.mockRestore();
  });
});
