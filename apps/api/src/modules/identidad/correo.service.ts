import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV, type Env } from '../../config/env';

export type DatosCitaCorreoHU051 = {
  tutorNombre: string;
  tutorCorreo: string;
  mascotaNombre: string;
  servicioNombre: string;
  aliadoNombre: string;
  administradorCorreo: string | null;
  administradorNombre: string | null;
  inicio: string;
};

export type DatosPqrsHU068 = {
  asunto: string;
  descripcion: string;
  usuarioNombre: string;
  usuarioCorreo: string;
};

@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private readonly transporte?: Transporter;
  private verificadoHasta = 0;
  private verificacionPendiente?: Promise<boolean>;

  constructor(@Inject(ENV) private readonly env: Env) {
    const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD } = env;
    if (SMTP_HOST && SMTP_PORT && SMTP_SECURE !== undefined) {
      this.transporte = createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_SECURE,
        ...(SMTP_USER && SMTP_PASSWORD ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } } : {}),
      });
    }
  }

  get disponible(): boolean {
    return Boolean(this.transporte && this.env.MAIL_FROM);
  }

  async verificarConexion(): Promise<boolean> {
    if (!this.disponible || !this.transporte) return false;
    if (Date.now() < this.verificadoHasta) return true;
    if (this.verificacionPendiente) return this.verificacionPendiente;

    this.verificacionPendiente = this.transporte
      .verify()
      .then(() => {
        this.verificadoHasta = Date.now() + 60_000;
        return true;
      })
      .catch((error: unknown) => {
        const codigo =
          typeof error === 'object' && error !== null && 'code' in error
            ? String(error.code)
            : 'sin código';
        this.logger.error(`No se pudo verificar el servidor SMTP (${codigo})`);
        return false;
      })
      .finally(() => {
        this.verificacionPendiente = undefined;
      });

    return this.verificacionPendiente;
  }

  async enviarCodigoRecuperacion(correo: string, nombre: string, codigo: string): Promise<void> {
    if (!this.disponible || !this.transporte || !this.env.MAIL_FROM) {
      throw new ServiceUnavailableException(
        'El envío de correos de recuperación todavía no está configurado.',
      );
    }

    await this.transporte.sendMail({
      from: this.env.MAIL_FROM,
      to: correo,
      subject: 'Tu código para restablecer la contraseña de Veto',
      text: [
        `Hola${nombre ? ` ${nombre}` : ''},`,
        '',
        `Tu código de recuperación es: ${codigo}`,
        '',
        'El código vence en 10 minutos y solo se puede usar una vez.',
        'Si no solicitaste este cambio, puedes ignorar este correo.',
        '',
        'Equipo Veto',
      ].join('\n'),
    });
  }

  /** HU-068: envía una PQRS sin guardar su contenido en la aplicación. */
  async enviarPqrsHU068(datos: DatosPqrsHU068): Promise<void> {
    const destino = this.env.PQRS_DESTINO;
    if (!destino || !this.disponible || !this.transporte || !this.env.MAIL_FROM) {
      throw new ServiceUnavailableException(
        'El correo de soporte no está configurado. Intenta más tarde.',
      );
    }

    try {
      await this.transporte.sendMail({
        from: this.env.MAIL_FROM,
        to: destino,
        replyTo: datos.usuarioCorreo,
        // HU-069: el asunto del usuario en el título distingue cada caso (e hilo) en el buzón del
        // equipo. Sin saltos de línea y acotado para que no rompa ni alargue la cabecera.
        subject: `PQRS: ${datos.asunto.replace(/\s+/g, ' ').trim().slice(0, 120)}`,
        text: [
          'Se recibió una nueva PQRS desde Veto.',
          '',
          `Nombre: ${datos.usuarioNombre}`,
          `Correo: ${datos.usuarioCorreo}`,
          '',
          `Asunto: ${datos.asunto}`,
          '',
          'Descripción:',
          datos.descripcion,
        ].join('\n'),
      });
    } catch (error) {
      const codigo =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : error instanceof Error
            ? error.name
            : 'sin código';
      // No registrar asunto, descripción ni datos personales del mensaje.
      this.logger.error(`Falló el correo HU-068 (SMTP no aceptó el mensaje; ${codigo})`);
      throw new ServiceUnavailableException(
        'No fue posible enviar tu mensaje al correo de Equipo Veto. Intenta de nuevo.',
      );
    }
  }

  async enviarAvisoPedidoCancelado(
    correo: string,
    nombre: string,
    pedidoId: string,
    tienda: string,
  ): Promise<void> {
    if (!this.disponible || !this.transporte || !this.env.MAIL_FROM) {
      throw new ServiceUnavailableException('El envío de correos todavía no está configurado.');
    }

    await this.transporte.sendMail({
      from: this.env.MAIL_FROM,
      to: correo,
      subject: 'Pedido cancelado en Veto',
      text: [
        `Hola${nombre ? ` ${nombre}` : ''},`,
        '',
        `Te informamos que el pedido ${pedidoId} de ${tienda} fue cancelado por el tutor.`,
        'Puedes consultar el estado actualizado en Veto.',
        '',
        'Equipo Veto',
      ].join('\n'),
    });
  }

  async enviarBienvenidaHU051(correo: string, nombre: string): Promise<void> {
    await this.enviarHU051(
      'registro',
      correo,
      'Tu cuenta de Veto está lista',
      [
        `Hola${nombre ? ` ${nombre}` : ''},`,
        '',
        'Tu cuenta de Veto se creó correctamente.',
        `Ya puedes ingresar con ${correo}.`,
        'Por seguridad, nunca compartas tu contraseña por correo.',
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarConfirmacionEliminacionHU051(correo: string, nombre: string): Promise<void> {
    await this.enviarHU051(
      'eliminación de cuenta',
      correo,
      'Confirmación de eliminación de tu cuenta de Veto',
      [
        `Hola${nombre ? ` ${nombre}` : ''},`,
        '',
        'Confirmamos que tu cuenta de Veto fue eliminada.',
        'Este mensaje se envió a la dirección que estaba asociada a la cuenta antes de eliminarla.',
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarConfirmacionCitaHU051(datos: DatosCitaCorreoHU051): Promise<void> {
    await this.enviarHU051(
      'cita confirmada',
      datos.tutorCorreo,
      'Tu cita está confirmada',
      [
        `Hola ${datos.tutorNombre},`,
        '',
        `Tu cita para ${datos.mascotaNombre} con ${datos.aliadoNombre} está confirmada.`,
        `Servicio: ${datos.servicioNombre}.`,
        `Fecha y hora: ${this.fechaHoraCita(datos.inicio)}.`,
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarRecepcionSolicitudCitaHU051(datos: DatosCitaCorreoHU051): Promise<void> {
    await this.enviarHU051(
      'solicitud de cita recibida',
      datos.tutorCorreo,
      'Recibimos tu solicitud de cita',
      [
        `Hola ${datos.tutorNombre},`,
        '',
        `Recibimos tu solicitud de cita para ${datos.mascotaNombre} con ${datos.aliadoNombre}.`,
        `Servicio: ${datos.servicioNombre}.`,
        `Fecha y hora solicitadas: ${this.fechaHoraCita(datos.inicio)}.`,
        'El aliado debe confirmar la solicitud.',
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarAvisoSolicitudCitaHU051(datos: DatosCitaCorreoHU051): Promise<void> {
    await this.enviarHU051(
      'solicitud de cita pendiente',
      datos.administradorCorreo,
      'Nueva solicitud de cita pendiente',
      [
        `Hola${datos.administradorNombre ? ` ${datos.administradorNombre}` : ''},`,
        '',
        `${datos.tutorNombre} solicitó una cita para ${datos.mascotaNombre}.`,
        `Servicio: ${datos.servicioNombre}.`,
        `Fecha y hora solicitadas: ${this.fechaHoraCita(datos.inicio)}.`,
        'La solicitud está pendiente de confirmación.',
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarConfirmacionSolicitudAdopcion(
    correo: string,
    nombreTutor: string,
    nombreMascota: string,
  ): Promise<void> {
    await this.enviarMensaje(
      'HU-095',
      'confirmación de solicitud de adopción',
      correo,
      'Recibimos tu solicitud de adopción',
      [
        `Hola, ${nombreTutor}.`,
        '',
        `Recibimos correctamente tu solicitud de adopción para ${nombreMascota}.`,
        'Este correo confirma la recepción de tu solicitud.',
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarCancelacionCitaHU051(
    datos: DatosCitaCorreoHU051,
    iniciadaPor: 'TUTOR' | 'ALIADO',
  ): Promise<void> {
    const alAdministrador = iniciadaPor === 'TUTOR';
    const nombreDestinatario = alAdministrador ? datos.administradorNombre : datos.tutorNombre;
    await this.enviarHU051(
      'cancelación de cita',
      alAdministrador ? datos.administradorCorreo : datos.tutorCorreo,
      alAdministrador ? 'Cita cancelada por el tutor' : 'Tu cita fue cancelada',
      [
        `Hola${nombreDestinatario ? ` ${nombreDestinatario}` : ''},`,
        '',
        alAdministrador
          ? `${datos.tutorNombre} canceló la cita para ${datos.mascotaNombre}.`
          : `El aliado ${datos.aliadoNombre} canceló tu cita para ${datos.mascotaNombre}.`,
        `Servicio: ${datos.servicioNombre}.`,
        `Fecha y hora: ${this.fechaHoraCita(datos.inicio)}.`,
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  async enviarReprogramacionCitaHU051(
    datos: DatosCitaCorreoHU051,
    iniciadaPor: 'TUTOR' | 'ALIADO',
  ): Promise<void> {
    const alAdministrador = iniciadaPor === 'TUTOR';
    const nombreDestinatario = alAdministrador ? datos.administradorNombre : datos.tutorNombre;
    await this.enviarHU051(
      'reprogramación de cita',
      alAdministrador ? datos.administradorCorreo : datos.tutorCorreo,
      alAdministrador ? 'Cita reprogramada por el tutor' : 'Tu cita fue reprogramada',
      [
        `Hola${nombreDestinatario ? ` ${nombreDestinatario}` : ''},`,
        '',
        alAdministrador
          ? `${datos.tutorNombre} reprogramó la cita para ${datos.mascotaNombre}.`
          : `El aliado ${datos.aliadoNombre} reprogramó tu cita para ${datos.mascotaNombre}.`,
        `Servicio: ${datos.servicioNombre}.`,
        `Nueva fecha y hora: ${this.fechaHoraCita(datos.inicio)}.`,
        '',
        'Equipo Veto',
      ].join('\n'),
    );
  }

  private async enviarHU051(
    evento: string,
    correo: string | null,
    asunto: string,
    texto: string,
  ): Promise<void> {
    return this.enviarMensaje('HU-051', evento, correo, asunto, texto);
  }

  private async enviarMensaje(
    historia: 'HU-051' | 'HU-095',
    evento: string,
    correo: string | null,
    asunto: string,
    texto: string,
  ): Promise<void> {
    if (!correo) {
      this.logger.error(`No se envió correo ${historia} (${evento}; destinatario no disponible)`);
      return;
    }

    if (!this.disponible || !this.transporte || !this.env.MAIL_FROM) {
      this.logger.error(`No se envió correo ${historia} (${evento}; SMTP no configurado)`);
      return;
    }

    try {
      await this.transporte.sendMail({
        from: this.env.MAIL_FROM,
        to: correo,
        subject: asunto,
        text: texto,
      });
    } catch (error) {
      const codigo =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : error instanceof Error
            ? error.name
            : 'sin código';
      this.logger.error(`Falló el correo ${historia} (${evento}; ${codigo})`);
    }
  }

  private fechaHoraCita(inicio: string): string {
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'America/Bogota',
    }).format(new Date(inicio));
  }
}
