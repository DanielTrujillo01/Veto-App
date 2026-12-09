import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  CambiarEstadoMascotaAdopcion,
  EditarMascotaAdopcion,
  FiltrosCatalogoAdopcion,
  MascotaAdopcion,
  MascotaAdopcionPublica,
  ListarMascotasAdopcion,
  PublicarMascotaAdopcion,
  BorradorSolicitudAdopcion,
  GuardarPasoSolicitudAdopcion,
  SolicitudAdopcionCreada,
  SolicitudAdopcionTutor,
  SolicitudAdopcionCancelada,
  SolicitudAdopcionFundacion,
  SolicitudAdopcionDetalleFundacion,
  SolicitudAdopcionDecision,
  DecisionSolicitudAdopcion,
  EstadoModeracion,
} from '@veto/shared';
import { datosPersonalesCompletosSchema } from '@veto/shared';
import { DatabaseService, type Consultor } from '../../database/database.service';
import { esErrorPg, PG } from '../../common/validacion';
import { CorreoService } from '../identidad/correo.service';
import { AdopcionRepository } from './adopcion.repository';

@Injectable()
export class AdopcionService {
  private readonly logger = new Logger(AdopcionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly repository: AdopcionRepository,
    private readonly correo: CorreoService,
  ) {}

  listarMediosParaModeracion(client: Consultor, estado?: EstadoModeracion) {
    return this.repository.listarMediosParaModeracion(client, estado);
  }

  async cambiarModeracionMedio(client: Consultor, medioId: string, estado: EstadoModeracion) {
    const medio = await this.repository.cambiarModeracionMedio(client, medioId, estado);
    if (!medio) throw new NotFoundException('El medio de adopción no existe');
    return medio;
  }

  /** HU-092: cancela una solicitud del tutor si el proceso aún permite retirarla. */
  cancelarSolicitud(tutorId: string, solicitudId: string): Promise<SolicitudAdopcionCancelada> {
    return this.database.withUser(tutorId, async (client) => {
      const estado = await this.repository.bloquearSolicitudPropia(client, solicitudId, tutorId);
      if (!estado) throw new NotFoundException('La solicitud no existe o no te pertenece');
      if (!ESTADOS_CANCELABLES_SOLICITUD.some((estadoPermitido) => estadoPermitido === estado)) {
        throw new ConflictException(
          `No puedes cancelar una solicitud en estado ${estado}. ` +
            'Solo se cancelan solicitudes ENVIADA, EN_REVISION, ENTREVISTA o APROBADA.',
        );
      }
      const cancelada = await this.repository.marcarSolicitudCancelada(client, solicitudId);
      if (!cancelada) {
        throw new ConflictException('La solicitud cambió y ya no se puede cancelar');
      }
      // Una aprobación deja la mascota EN_PROCESO; al cancelarla vuelve a quedar disponible.
      if (estado === 'APROBADA') {
        await this.repository.reponerMascotaTrasCancelacion(client, solicitudId);
      }
      return cancelada;
    });
  }

  /** HU-091: consulta el estado actual directamente de las solicitudes del tutor. */
  listarSolicitudesDelTutor(tutorId: string): Promise<SolicitudAdopcionTutor[]> {
    return this.repository.listarSolicitudesDelTutor(this.database, tutorId);
  }

  /** HU-093: lista solicitudes de una publicación que pertenece a la fundación autenticada. */
  listarSolicitudesDeMascota(
    usuarioId: string,
    mascotaId: string,
  ): Promise<SolicitudAdopcionFundacion[]> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      if (!(await this.repository.publicacionDeFundacion(client, mascotaId, fundacionId))) {
        throw new NotFoundException('La publicación no existe o no pertenece a tu fundación');
      }
      return this.repository.listarSolicitudesDePublicacion(client, mascotaId, fundacionId);
    });
  }

  /** HU-094: abre los datos del formulario solo para la fundación propietaria. */
  obtenerSolicitudParaFundacion(
    usuarioId: string,
    solicitudId: string,
  ): Promise<SolicitudAdopcionDetalleFundacion> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      const solicitud = await this.repository.detalleSolicitudDeFundacion(
        client,
        solicitudId,
        fundacionId,
      );
      if (!solicitud)
        throw new NotFoundException('La solicitud no existe o no pertenece a tu fundación');
      return solicitud;
    });
  }

  /** HU-094: guarda calificación y/o un cambio válido del proceso de adopción. */
  decidirSolicitud(
    usuarioId: string,
    solicitudId: string,
    decision: DecisionSolicitudAdopcion,
  ): Promise<SolicitudAdopcionDecision> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      const estadoActual = await this.repository.bloquearSolicitudDeFundacion(
        client,
        solicitudId,
        fundacionId,
      );
      if (!estadoActual) {
        throw new NotFoundException('La solicitud no existe o no pertenece a tu fundación');
      }
      if (decision.estado === estadoActual && decision.calificacion === undefined) {
        throw new ConflictException(`La solicitud ya está en estado ${estadoActual}`);
      }
      if (decision.estado && decision.estado !== estadoActual) {
        const siguientes = TRANSICIONES_SOLICITUD[estadoActual];
        if (!siguientes.includes(decision.estado)) {
          throw new ConflictException(
            `No se puede cambiar la solicitud de ${estadoActual} a ${decision.estado}`,
          );
        }
      }
      if (
        decision.calificacion !== undefined &&
        !ESTADOS_CALIFICABLES_SOLICITUD.some((estado) => estado === estadoActual)
      ) {
        throw new ConflictException(
          `No se puede calificar una solicitud en estado ${estadoActual}`,
        );
      }
      const guardada = await this.repository.guardarDecisionSolicitud(
        client,
        solicitudId,
        usuarioId,
        decision,
      );
      if (!guardada) throw new ConflictException('La solicitud cambió durante la revisión');
      return guardada;
    });
  }

  async obtenerBorradorSolicitud(
    tutorId: string,
    mascotaId: string,
  ): Promise<BorradorSolicitudAdopcion | null> {
    return this.database.withUser(tutorId, async (client) => {
      await this.exigirPublicacionDisponible(client, mascotaId);
      if (await this.repository.tieneSolicitudActiva(client, mascotaId, tutorId)) {
        throw new ConflictException('Ya tienes una solicitud activa para esta mascota');
      }
      return this.repository.obtenerBorrador(client, mascotaId, tutorId);
    });
  }

  async guardarPasoSolicitud(
    tutorId: string,
    mascotaId: string,
    datos: GuardarPasoSolicitudAdopcion,
    identidadTutor: { nombreCompleto: string; telefono: string; cedula: string | null },
  ): Promise<BorradorSolicitudAdopcion> {
    return this.database.withUser(tutorId, async (client) => {
      await this.exigirPublicacionDisponible(client, mascotaId);
      if (await this.repository.tieneSolicitudActiva(client, mascotaId, tutorId)) {
        throw new ConflictException('Ya tienes una solicitud activa para esta mascota');
      }
      const borrador = await this.repository.obtenerBorrador(client, mascotaId, tutorId, true);
      if (datos.paso === 'hogar' && !borrador?.datosPersonales) {
        throw new BadRequestException('Completa y guarda primero el paso de datos personales');
      }
      if (datos.paso === 'experiencia' && !borrador?.hogar) {
        throw new BadRequestException('Completa y guarda primero el paso del hogar');
      }
      if (datos.paso === 'motivacion' && !borrador?.experiencia) {
        throw new BadRequestException('Completa y guarda primero el paso de experiencia');
      }
      let datosPaso = datos;
      if (datos.paso === 'datos-personales') {
        const personales = datosPersonalesCompletosSchema.safeParse({
          nombreCompleto:
            datos.respuestas.nombreCompleto ??
            identidadTutor.nombreCompleto ??
            borrador?.datosPersonales?.nombreCompleto,
          telefono:
            datos.respuestas.telefono ??
            identidadTutor.telefono ??
            borrador?.datosPersonales?.telefono,
          cedula:
            datos.respuestas.cedula ?? identidadTutor.cedula ?? borrador?.datosPersonales?.cedula,
          direccion: datos.respuestas.direccion ?? borrador?.datosPersonales?.direccion,
        });
        if (!personales.success) {
          const errores: Record<string, string> = {};
          for (const error of personales.error.issues) {
            const campo = error.path.join('.') || '_';
            errores[campo] ??=
              campo === 'cedula'
                ? 'Completa la cédula en el formulario o en tu perfil'
                : `Completa ${campo} en el formulario o en tu perfil`;
          }
          throw new BadRequestException({
            message: 'Completa los datos personales requeridos',
            errores,
          });
        }
        datosPaso = { paso: 'datos-personales', respuestas: personales.data };
      }
      return this.repository.guardarPaso(client, mascotaId, tutorId, datosPaso);
    });
  }

  async enviarSolicitud(tutorId: string, mascotaId: string): Promise<SolicitudAdopcionCreada> {
    const solicitud = await this.database.withUser(tutorId, async (client) => {
      await this.exigirPublicacionDisponible(client, mascotaId);
      // Al enviar se borra el borrador: un reintento (o doble clic) ya no lo encuentra y se
      // confundiría con un formulario incompleto. Se avisa antes con el mismo 409 de GET y PUT.
      if (await this.repository.tieneSolicitudActiva(client, mascotaId, tutorId)) {
        throw new ConflictException('Ya tienes una solicitud activa para esta mascota');
      }
      try {
        const creada = await this.repository.crearSolicitud(client, mascotaId, tutorId);
        if (creada) return creada;
        const borrador = await this.repository.obtenerBorrador(client, mascotaId, tutorId);
        const pendientes: string[] = [];
        if (!borrador?.datosPersonales) {
          pendientes.push('datos personales');
        }
        if (!borrador?.hogar) {
          pendientes.push('hogar');
        }
        if (!borrador?.experiencia) {
          pendientes.push('experiencia');
        }
        if (!borrador?.motivacion) pendientes.push('motivación para adoptar');
        throw new BadRequestException({
          message: 'Completa todos los pasos antes de enviar la solicitud',
          pendientes,
        });
      } catch (error) {
        if (esErrorPg(error, PG.UNICO)) {
          throw new ConflictException('Ya tienes una solicitud activa para esta mascota');
        }
        throw error;
      }
    });

    await this.enviarConfirmacionSolicitud(tutorId, solicitud.id);
    return solicitud;
  }

  private async enviarConfirmacionSolicitud(tutorId: string, solicitudId: string): Promise<void> {
    try {
      const datos = await this.repository.obtenerDatosCorreoSolicitud(
        this.database,
        solicitudId,
        tutorId,
      );
      if (!datos) {
        throw new Error('No se encontraron los datos persistidos del tutor y la mascota');
      }
      await this.correo.enviarConfirmacionSolicitudAdopcion(
        datos.tutor_correo,
        datos.tutor_nombre,
        datos.mascota_nombre,
      );
    } catch (error) {
      this.logger.error(
        `No se pudo completar el correo de confirmación HU-095 para la solicitud ${solicitudId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async exigirPublicacionDisponible(client: PoolClient, mascotaId: string): Promise<void> {
    if (!(await this.repository.publicacionDisponible(client, mascotaId))) {
      throw new NotFoundException('La mascota no está disponible para recibir solicitudes');
    }
  }

  async publicar(usuarioId: string, datos: PublicarMascotaAdopcion): Promise<MascotaAdopcion> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacion = await client.query<{ id: string }>(
        `SELECT id FROM aliado
          WHERE usuario_id = $1 AND tipo = 'FUNDACION' AND estado = 'ACTIVO'`,
        [usuarioId],
      );
      if (!fundacion.rows[0]) {
        throw new ForbiddenException('La fundación debe estar autorizada para publicar mascotas');
      }
      return this.repository.insertar(client, fundacion.rows[0].id, datos);
    });
  }

  async listarPropias(
    usuarioId: string,
    filtro: ListarMascotasAdopcion = {},
  ): Promise<MascotaAdopcion[]> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      return this.repository.listarDeFundacion(client, fundacionId, filtro.estado);
    });
  }

  async editar(
    usuarioId: string,
    publicacionId: string,
    datos: EditarMascotaAdopcion,
  ): Promise<MascotaAdopcion> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      const publicacion = await this.repository.actualizar(
        client,
        publicacionId,
        fundacionId,
        datos,
      );
      if (!publicacion)
        throw new NotFoundException('La publicación no existe o no pertenece a tu fundación');
      return publicacion;
    });
  }

  async cambiarEstado(
    usuarioId: string,
    publicacionId: string,
    datos: CambiarEstadoMascotaAdopcion,
  ): Promise<MascotaAdopcion> {
    return this.database.withUser(usuarioId, async (client) => {
      const fundacionId = await this.fundacionActiva(client, usuarioId);
      const actual = await client.query<{ estado: MascotaAdopcion['estado'] }>(
        `SELECT estado FROM mascota_adopcion WHERE id = $1 AND fundacion_id = $2`,
        [publicacionId, fundacionId],
      );
      const estadoActual = actual.rows[0]?.estado;
      if (!estadoActual) {
        throw new NotFoundException('La publicación no existe o no pertenece a tu fundación');
      }
      if (!TRANSICIONES[estadoActual].includes(datos.estado)) {
        throw new ConflictException(`No se puede cambiar de ${estadoActual} a ${datos.estado}`);
      }
      const publicacion = await this.repository.cambiarEstado(
        client,
        publicacionId,
        fundacionId,
        datos.estado,
      );
      return publicacion as MascotaAdopcion;
    });
  }

  listarCatalogo(filtros: FiltrosCatalogoAdopcion = {}): Promise<MascotaAdopcionPublica[]> {
    return this.repository.listarPublicas(this.database, filtros);
  }

  async obtenerPublica(mascotaId: string): Promise<MascotaAdopcionPublica> {
    const mascota = await this.repository.buscarPublica(this.database, mascotaId);
    if (!mascota) throw new NotFoundException('La mascota no está disponible para adopción');
    return mascota;
  }

  private async fundacionActiva(client: PoolClient, usuarioId: string): Promise<string> {
    const fundacion = await client.query<{ id: string }>(
      `SELECT id FROM aliado
        WHERE usuario_id = $1 AND tipo = 'FUNDACION' AND estado = 'ACTIVO'`,
      [usuarioId],
    );
    if (!fundacion.rows[0]) {
      throw new ForbiddenException(
        'La fundación debe estar autorizada para gestionar publicaciones',
      );
    }
    return fundacion.rows[0].id;
  }
}

const TRANSICIONES: Record<MascotaAdopcion['estado'], MascotaAdopcion['estado'][]> = {
  DISPONIBLE: ['PAUSADA', 'EN_PROCESO', 'RETIRADA'],
  PAUSADA: ['DISPONIBLE', 'RETIRADA'],
  EN_PROCESO: ['DISPONIBLE', 'ADOPTADA', 'RETIRADA'],
  ADOPTADA: [],
  RETIRADA: [],
};

const ESTADOS_CANCELABLES_SOLICITUD = ['ENVIADA', 'EN_REVISION', 'ENTREVISTA', 'APROBADA'] as const;
const ESTADOS_CALIFICABLES_SOLICITUD = [
  'ENVIADA',
  'EN_REVISION',
  'ENTREVISTA',
  'APROBADA',
] as const;
const TRANSICIONES_SOLICITUD: Record<
  SolicitudAdopcionFundacion['estado'],
  SolicitudAdopcionFundacion['estado'][]
> = {
  ENVIADA: ['EN_REVISION', 'CANCELADA'],
  EN_REVISION: ['ENTREVISTA', 'APROBADA', 'RECHAZADA', 'CANCELADA'],
  ENTREVISTA: ['APROBADA', 'RECHAZADA', 'CANCELADA'],
  APROBADA: ['ADOPCION_COMPLETADA', 'CANCELADA'],
  RECHAZADA: [],
  ADOPCION_COMPLETADA: [],
  CANCELADA: [],
};
