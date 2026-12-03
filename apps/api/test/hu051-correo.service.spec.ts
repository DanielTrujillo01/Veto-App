import { Logger } from '@nestjs/common';
import type { Env } from '../src/config/env';
import { CorreoService, type DatosCitaCorreoHU051 } from '../src/modules/identidad/correo.service';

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

const cita: DatosCitaCorreoHU051 = {
  tutorNombre: 'Ana Tutora',
  tutorCorreo: 'ana@example.com',
  mascotaNombre: 'Luna',
  servicioNombre: 'Consulta general',
  aliadoNombre: 'Clínica Central',
  administradorCorreo: 'clinica@example.com',
  administradorNombre: 'Administrador',
  inicio: '2026-12-10T18:00:00.000Z',
};

function crearCorreo() {
  const correo = new CorreoService(SMTP_ENV);
  const transporte = { sendMail: jest.fn().mockResolvedValue(undefined) };
  Object.defineProperty(correo, 'transporte', { value: transporte });
  return { correo, transporte };
}

describe('CorreoService · HU-051', () => {
  it('envía bienvenida al correo registrado sin incluir credenciales', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarBienvenidaHU051('ana@example.com', 'Ana');

    expect(transporte.sendMail).toHaveBeenCalledWith({
      from: SMTP_ENV.MAIL_FROM,
      to: 'ana@example.com',
      subject: 'Tu cuenta de Veto está lista',
      text: expect.stringContaining('Tu cuenta de Veto se creó correctamente'),
    });
    expect(transporte.sendMail.mock.calls[0][0].text).not.toContain('password');
  });

  it('queda disponible cuando recibe la configuración SMTP del .env', () => {
    expect(new CorreoService(SMTP_ENV).disponible).toBe(true);
  });

  it('confirma la eliminación en el correo previo a la anonimización', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarConfirmacionEliminacionHU051('ana@example.com', 'Ana');

    expect(transporte.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ana@example.com',
        subject: 'Confirmación de eliminación de tu cuenta de Veto',
        text: expect.stringContaining('tu cuenta de Veto fue eliminada'),
      }),
    );
    expect(transporte.sendMail.mock.calls[0][0].text).not.toContain('eliminado+');
  });

  it('distingue la confirmación de cita del aviso de solicitud pendiente', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarConfirmacionCitaHU051(cita);
    await correo.enviarRecepcionSolicitudCitaHU051(cita);
    await correo.enviarAvisoSolicitudCitaHU051(cita);

    expect(transporte.sendMail.mock.calls.map(([mensaje]) => mensaje.to)).toEqual([
      cita.tutorCorreo,
      cita.tutorCorreo,
      cita.administradorCorreo,
    ]);
    expect(transporte.sendMail.mock.calls.map(([mensaje]) => mensaje.subject)).toEqual([
      'Tu cita está confirmada',
      'Recibimos tu solicitud de cita',
      'Nueva solicitud de cita pendiente',
    ]);
    expect(transporte.sendMail.mock.calls[2][0].text).toContain(
      'La solicitud está pendiente de confirmación.',
    );
  });

  it('dirige la cancelación a la contraparte según quién la inició', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarCancelacionCitaHU051(cita, 'TUTOR');
    await correo.enviarCancelacionCitaHU051(cita, 'ALIADO');

    expect(transporte.sendMail.mock.calls.map(([mensaje]) => mensaje.to)).toEqual([
      'clinica@example.com',
      'ana@example.com',
    ]);
  });

  it('avisa la nueva fecha y hora al destinatario de una reprogramación', async () => {
    const { correo, transporte } = crearCorreo();

    await correo.enviarReprogramacionCitaHU051(cita, 'TUTOR');

    expect(transporte.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'clinica@example.com',
        subject: 'Cita reprogramada por el tutor',
        text: expect.stringContaining('10 de diciembre de 2026'),
      }),
    );
  });

  it('registra el fallo SMTP sin lanzar ni alterar la operación principal', async () => {
    const { correo, transporte } = crearCorreo();
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    transporte.sendMail.mockRejectedValue(
      Object.assign(new Error('SMTP error'), { code: 'EAUTH' }),
    );

    await expect(correo.enviarBienvenidaHU051('ana@example.com', 'Ana')).resolves.toBeUndefined();

    expect(errorLogger).toHaveBeenCalledWith(expect.stringContaining('EAUTH'));
    errorLogger.mockRestore();
  });
});
