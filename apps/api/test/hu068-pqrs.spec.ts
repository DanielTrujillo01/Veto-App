import request from 'supertest';
import { ServiceUnavailableException } from '@nestjs/common';
import { CorreoService } from '../src/modules/identidad/correo.service';
import { PqrsModule } from '../src/modules/pqrs/pqrs.module';
import { COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const RUTA = '/api/pqrs';

function baseDatos(usuario: UsuarioPrueba | null = TUTOR) {
  return crearBdFalsa(() => undefined, usuario);
}

describe('HU-068 · envío autenticado de PQRS', () => {
  afterEach(() => jest.restoreAllMocks());

  it('requiere sesión', async () => {
    const app = await crearApp([PqrsModule], baseDatos(null).db);
    await request(app.getHttpServer())
      .post(RUTA)
      .send({ asunto: 'Ayuda', descripcion: 'Necesito ayuda.' })
      .expect(401);
    await app.close();
  });

  it('usa remitente de la sesión, confirma aceptación y no guarda un caso', async () => {
    const datos = baseDatos();
    const envio = jest.spyOn(CorreoService.prototype, 'enviarPqrsHU068').mockResolvedValue();
    const app = await crearApp([PqrsModule], datos.db);

    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ asunto: 'Consulta sobre mi cuenta', descripcion: 'Quiero actualizar mis datos.' })
      .expect(200)
      .expect({ confirmacion: 'Mensaje enviado al correo de Equipo Veto' });

    expect(envio).toHaveBeenCalledWith({
      asunto: 'Consulta sobre mi cuenta',
      descripcion: 'Quiero actualizar mis datos.',
      usuarioNombre: TUTOR.nombre,
      usuarioCorreo: TUTOR.correo,
    });
    expect(datos.consultas.every(({ sql }) => !/\b(insert|update|delete)\b/i.test(sql))).toBe(true);
    await app.close();
  });

  it.each([
    [{ asunto: ' ', descripcion: 'Descripción válida' }],
    [{ asunto: 'Asunto válido', descripcion: '  ' }],
    [{ asunto: 'x'.repeat(501), descripcion: 'Descripción válida' }],
    [{ asunto: 'Asunto válido', descripcion: 'x'.repeat(501) }],
    [{ asunto: 'Asunto válido', descripcion: 'Descripción válida', correo: 'otro@example.com' }],
  ])('rechaza campos inválidos o datos de remitente enviados por el cliente', async (cuerpo) => {
    const envio = jest.spyOn(CorreoService.prototype, 'enviarPqrsHU068').mockResolvedValue();
    const app = await crearApp([PqrsModule], baseDatos().db);
    await request(app.getHttpServer()).post(RUTA).set('Cookie', COOKIE).send(cuerpo).expect(400);
    expect(envio).not.toHaveBeenCalled();
    await app.close();
  });

  it('acepta campos de exactamente 500 caracteres', async () => {
    const envio = jest.spyOn(CorreoService.prototype, 'enviarPqrsHU068').mockResolvedValue();
    const app = await crearApp([PqrsModule], baseDatos().db);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ asunto: 'a'.repeat(500), descripcion: 'd'.repeat(500) })
      .expect(200);
    expect(envio).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('no confirma si el servicio SMTP no acepta el mensaje', async () => {
    jest
      .spyOn(CorreoService.prototype, 'enviarPqrsHU068')
      .mockRejectedValue(new ServiceUnavailableException('SMTP no disponible'));
    const app = await crearApp([PqrsModule], baseDatos().db);
    await request(app.getHttpServer())
      .post(RUTA)
      .set('Cookie', COOKIE)
      .send({ asunto: 'Ayuda', descripcion: 'Necesito ayuda.' })
      .expect(503);
    await app.close();
  });
});
