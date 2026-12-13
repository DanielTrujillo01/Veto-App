import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Env } from '../src/config/env';
import { CorreoService } from '../src/modules/identidad/correo.service';

const ENV_CORREO: Env = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://prueba',
  API_PORT: 3001,
  WEB_ORIGIN: 'http://localhost:3000',
  SMTP_HOST: 'localhost',
  SMTP_PORT: 1025,
  SMTP_SECURE: false,
  MAIL_FROM: 'Veto <no-reply@veto.local>',
  PQRS_DESTINO: 'equipo@veto.local',
};

function crearCorreo() {
  const correo = new CorreoService(ENV_CORREO);
  const transporte = { sendMail: jest.fn().mockResolvedValue(undefined) };
  Object.defineProperty(correo, 'transporte', { value: transporte });
  return { correo, transporte };
}

describe('CorreoService · HU-068', () => {
  afterEach(() => jest.restoreAllMocks());

  const datos = {
    asunto: 'Consulta sobre una cita',
    descripcion: 'Necesito revisar la fecha de mi cita.',
    usuarioNombre: 'Ana Tutora',
    usuarioCorreo: 'ana@example.com',
  };

  it('envía al buzón configurado y asigna Reply-To al correo autenticado', async () => {
    const { correo, transporte } = crearCorreo();
    await correo.enviarPqrsHU068(datos);
    expect(transporte.sendMail).toHaveBeenCalledWith({
      from: ENV_CORREO.MAIL_FROM,
      to: ENV_CORREO.PQRS_DESTINO,
      replyTo: datos.usuarioCorreo,
      subject: 'PQRS: Consulta sobre una cita',
      text: expect.stringContaining(datos.descripcion),
    });
    expect(transporte.sendMail.mock.calls[0][0].text).toContain(datos.usuarioNombre);
    expect(transporte.sendMail.mock.calls[0][0].text).toContain(datos.usuarioCorreo);
    expect(transporte.sendMail.mock.calls[0][0].text).toContain(datos.asunto);
  });

  it('HU-069: usa el asunto del usuario en el título sin saltos de línea y acotado', async () => {
    const { correo, transporte } = crearCorreo();
    await correo.enviarPqrsHU068({
      ...datos,
      asunto: `Primera línea\nBcc: otro@example.com ${'x'.repeat(200)}`,
    });
    const { subject } = transporte.sendMail.mock.calls[0][0] as { subject: string };
    expect(subject.startsWith('PQRS: Primera línea Bcc: otro@example.com')).toBe(true);
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject.length).toBeLessThanOrEqual('PQRS: '.length + 120);
  });

  it('devuelve 503 ante error SMTP y no registra el contenido', async () => {
    const { correo, transporte } = crearCorreo();
    const registrar = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    transporte.sendMail.mockRejectedValue(
      Object.assign(new Error(`Falló ${datos.descripcion}`), { code: 'ECONNECTION' }),
    );

    await expect(correo.enviarPqrsHU068(datos)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(registrar).toHaveBeenCalledWith(expect.stringContaining('HU-068'));
    expect(registrar.mock.calls.flat().join(' ')).not.toContain(datos.descripcion);
  });

  it('responde 503 si no está configurado el buzón', async () => {
    const envSinBuzon = { ...ENV_CORREO, PQRS_DESTINO: undefined };
    const correo = new CorreoService(envSinBuzon);
    await expect(correo.enviarPqrsHU068(datos)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
