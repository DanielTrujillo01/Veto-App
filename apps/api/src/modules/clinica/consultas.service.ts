import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AnotacionConsulta,
  AgregarFotoConsulta,
  ControlSeguimiento,
  CrearConsulta,
  CrearAnotacionConsulta,
  ConsultaDetalle,
  FotoConsulta,
  ListarConsultas,
  PaginaConsultas,
  ProgramarControl,
  RegistrarAnamnesis,
  RegistrarPlanClinico,
} from '@veto/shared';
import { DatabaseService, type Consultor } from '../../database/database.service';
import { esErrorPg, PG } from '../../common/validacion';
import { CitasService } from '../citas/citas.service';
import { BloqueosService } from '../servicios/bloqueos.service';
import { ConsultasRepository } from './consultas.repository';

const NO_ENCONTRADA = 'La consulta no existe o no está asignada a ti';

@Injectable()
export class ConsultasService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: ConsultasRepository,
    private readonly citas: CitasService,
    private readonly bloqueos: BloqueosService,
  ) {}

  /** HU-014: las consultas del veterinario (solo las suyas), de la más reciente a la más antigua. */
  async listarDelVeterinario(
    veterinarioId: string,
    filtros: ListarConsultas,
  ): Promise<PaginaConsultas> {
    const { items, total } = await this.repo.listar(this.db, veterinarioId, {
      estado: filtros.estado,
      limite: filtros.limite,
      desplazamiento: (filtros.pagina - 1) * filtros.limite,
    });
    return { items, total, pagina: filtros.pagina, limite: filtros.limite };
  }

  /**
   * HU-014: el detalle de una consulta propia. Para cualquier otro veterinario la consulta
   * "no existe" (404): no se revela que pertenece a un colega.
   */
  async obtenerDelVeterinario(veterinarioId: string, consultaId: string): Promise<ConsultaDetalle> {
    const consulta = await this.repo.buscarDelVeterinario(this.db, consultaId, veterinarioId);
    if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
    return consulta;
  }

  /** Historial paginado de consultas de una mascota perteneciente al tutor. */
  async listarDeMascotaDelTutor(
    tutorId: string,
    mascotaId: string,
    filtros: ListarConsultas,
  ): Promise<PaginaConsultas> {
    const { items, total } = await this.repo.listarDeMascotaDelTutor(this.db, mascotaId, tutorId, {
      estado: filtros.estado,
      limite: filtros.limite,
      desplazamiento: (filtros.pagina - 1) * filtros.limite,
    });
    return { items, total, pagina: filtros.pagina, limite: filtros.limite };
  }

  /** Detalle clínico de una consulta asociada a una mascota del tutor. */
  async obtenerDeMascotaDelTutor(
    tutorId: string,
    mascotaId: string,
    consultaId: string,
  ): Promise<ConsultaDetalle> {
    const consulta = await this.repo.buscarDeMascotaDelTutor(
      this.db,
      consultaId,
      mascotaId,
      tutorId,
    );
    if (!consulta) throw new NotFoundException('La consulta no existe para esta mascota');
    return consulta;
  }

  /** HU-042: cierra la consulta una sola vez y deja registrado quién lo hizo. */
  async cerrar(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
  ): Promise<ConsultaDetalle> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.exigirPropia(client, veterinarioId, consultaId);
      const cerrada = await this.repo.cerrar(client, consultaId, veterinarioId, usuarioId);
      if (!cerrada) throw new ConflictException('La consulta ya está cerrada');
      const consulta = await this.repo.buscarDelVeterinario(client, consultaId, veterinarioId);
      if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
      return consulta;
    });
  }

  /** HU-042: añade una corrección inmutable a una consulta cerrada propia. */
  async anotarCorreccion(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    datos: CrearAnotacionConsulta,
  ): Promise<AnotacionConsulta> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.exigirPropia(client, veterinarioId, consultaId);
      const anotacion = await this.repo.crearAnotacion(
        client,
        consultaId,
        veterinarioId,
        usuarioId,
        datos,
      );
      if (!anotacion) {
        throw new ConflictException('Las correcciones solo se registran en consultas cerradas');
      }
      return anotacion;
    });
  }

  /** HU-042: consulta el historial inmutable de correcciones de la consulta propia. */
  async listarAnotaciones(veterinarioId: string, consultaId: string): Promise<AnotacionConsulta[]> {
    await this.exigirPropia(this.db, veterinarioId, consultaId);
    return this.repo.listarAnotaciones(this.db, consultaId, veterinarioId);
  }

  /** HU-040: agrega una URL de foto a una consulta abierta propia. */
  async agregarFoto(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    datos: AgregarFotoConsulta,
  ): Promise<FotoConsulta> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.exigirPropia(client, veterinarioId, consultaId);
      const foto = await this.repo.agregarFoto(client, consultaId, veterinarioId, datos);
      if (!foto) throw new ConflictException('No se pueden agregar fotos a una consulta cerrada');
      return foto;
    });
  }

  /** HU-040: las fotos solo se listan al veterinario responsable de la consulta. */
  async listarFotos(veterinarioId: string, consultaId: string): Promise<FotoConsulta[]> {
    await this.exigirPropia(this.db, veterinarioId, consultaId);
    return this.repo.listarFotos(this.db, consultaId, veterinarioId);
  }

  /** HU-041: agenda un control de una hora y bloquea el mismo intervalo del calendario. */
  async programarControl(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    datos: ProgramarControl,
  ): Promise<ControlSeguimiento> {
    return this.db.withUser(usuarioId, async (client) => {
      const consulta = await this.datosConsultaAbierta(client, veterinarioId, consultaId);
      const intervalo = this.intervaloControl(datos);
      const bloqueo = await this.bloqueos.crearBloqueoControl(
        client,
        consulta.aliadoId,
        veterinarioId,
        intervalo.inicio,
        intervalo.fin,
      );
      const controlId = await this.repo.insertarControl(client, consultaId, bloqueo.id);
      return this.controlGuardado(client, consultaId, veterinarioId, controlId);
    });
  }

  /** HU-041: lista los controles ligados a una consulta propia. */
  async listarControles(veterinarioId: string, consultaId: string): Promise<ControlSeguimiento[]> {
    await this.exigirPropia(this.db, veterinarioId, consultaId);
    return this.repo.listarControles(this.db, consultaId, veterinarioId);
  }

  /** HU-041: mueve un control y su bloqueo de agenda dentro de una sola transacción. */
  async actualizarControl(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    controlId: string,
    datos: ProgramarControl,
  ): Promise<ControlSeguimiento> {
    return this.db.withUser(usuarioId, async (client) => {
      const consulta = await this.datosConsultaAbierta(client, veterinarioId, consultaId);
      const intervalo = this.intervaloControl(datos);
      const anterior = await this.repo.borrarControl(client, consultaId, veterinarioId, controlId);
      if (!anterior) throw new NotFoundException('El control no existe en esta consulta');

      await this.bloqueos.eliminarBloqueoControl(
        client,
        consulta.aliadoId,
        veterinarioId,
        anterior.bloqueoId,
      );
      const bloqueo = await this.bloqueos.crearBloqueoControl(
        client,
        consulta.aliadoId,
        veterinarioId,
        intervalo.inicio,
        intervalo.fin,
      );
      await this.repo.insertarControl(client, consultaId, bloqueo.id, {
        id: anterior.id,
        creadoEn: anterior.creadoEn,
      });
      return this.controlGuardado(client, consultaId, veterinarioId, controlId);
    });
  }

  /** HU-041: elimina el control y libera su hora en la agenda dentro de una sola transacción. */
  async cancelarControl(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    controlId: string,
  ): Promise<void> {
    await this.db.withUser(usuarioId, async (client) => {
      const consulta = await this.datosConsultaAbierta(client, veterinarioId, consultaId);
      const control = await this.repo.borrarControl(client, consultaId, veterinarioId, controlId);
      if (!control) throw new NotFoundException('El control no existe en esta consulta');
      await this.bloqueos.eliminarBloqueoControl(
        client,
        consulta.aliadoId,
        veterinarioId,
        control.bloqueoId,
      );
    });
  }

  private async datosConsultaAbierta(client: Consultor, veterinarioId: string, consultaId: string) {
    const consulta = await this.repo.datosParaControl(client, consultaId, veterinarioId);
    if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
    if (consulta.estado !== 'ABIERTA') {
      throw new ConflictException(
        'No se pueden programar, mover o cancelar controles en una consulta cerrada',
      );
    }
    return consulta;
  }

  private intervaloControl(datos: ProgramarControl): { inicio: string; fin: string } {
    const inicioMs = Date.parse(datos.fechaControl);
    if (!Number.isFinite(inicioMs) || inicioMs <= Date.now()) {
      throw new BadRequestException({
        message: 'Revisa la fecha del control',
        errores: { fechaControl: 'El control debe programarse para una fecha y hora futuras' },
      });
    }
    return {
      inicio: new Date(inicioMs).toISOString(),
      fin: new Date(inicioMs + 60 * 60 * 1_000).toISOString(),
    };
  }

  private async controlGuardado(
    client: Consultor,
    consultaId: string,
    veterinarioId: string,
    controlId: string,
  ): Promise<ControlSeguimiento> {
    const control = (await this.repo.listarControles(client, consultaId, veterinarioId)).find(
      (item) => item.id === controlId,
    );
    if (!control) throw new NotFoundException('No se pudo recuperar el control guardado');
    return control;
  }

  async crear(
    usuarioId: string,
    veterinarioId: string,
    datos: CrearConsulta,
  ): Promise<ConsultaDetalle> {
    return this.db.withUser(usuarioId, async (client) => {
      const cita = await this.citas.datosParaCrearConsulta(client, datos.citaId, veterinarioId);
      if (!cita) throw new NotFoundException('La cita no existe o no está asignada a ti');
      if (cita.estado !== 'AGENDADA' && cita.estado !== 'FINALIZADA') {
        throw new UnprocessableEntityException(
          'Solo puedes crear una consulta para una cita agendada o finalizada',
        );
      }

      let consultaId: string;
      try {
        consultaId = await this.repo.crear(client, {
          citaId: datos.citaId,
          mascotaId: cita.mascotaId,
          veterinarioId,
          datos,
        });
      } catch (error) {
        if (esErrorPg(error, PG.UNICO)) {
          throw new ConflictException('Ya existe una consulta para esta cita');
        }
        throw error;
      }

      const consulta = await this.repo.buscarDelVeterinario(client, consultaId, veterinarioId);
      if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
      return consulta;
    });
  }

  /** HU-037: registra o reemplaza la anamnesis de una consulta abierta propia. */
  async registrarAnamnesis(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    datos: RegistrarAnamnesis,
  ): Promise<ConsultaDetalle> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.exigirPropia(client, veterinarioId, consultaId);
      const guardada = await this.repo.guardarAnamnesis(client, consultaId, veterinarioId, datos);
      if (!guardada) {
        throw new ConflictException('No se puede registrar anamnesis en una consulta cerrada');
      }
      const consulta = await this.repo.buscarDelVeterinario(client, consultaId, veterinarioId);
      if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
      return consulta;
    });
  }

  /** HU-039: registra o reemplaza el plan clínico de una consulta abierta propia. */
  async registrarPlanClinico(
    usuarioId: string,
    veterinarioId: string,
    consultaId: string,
    datos: RegistrarPlanClinico,
  ): Promise<ConsultaDetalle> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.exigirPropia(client, veterinarioId, consultaId);
      const guardado = await this.repo.guardarPlanClinico(client, consultaId, veterinarioId, datos);
      if (!guardado) {
        throw new ConflictException('No se puede editar el plan clínico de una consulta cerrada');
      }
      const consulta = await this.repo.buscarDelVeterinario(client, consultaId, veterinarioId);
      if (!consulta) throw new NotFoundException(NO_ENCONTRADA);
      return consulta;
    });
  }

  /**
   * Para las acciones que modifican una consulta (registrar anamnesis, cerrar, anotar:
   * HU-037, 042): lanza 404 si la consulta no es del veterinario. Llamar con el `client` de la
   * transacción de `withUser`, antes de escribir.
   */
  async exigirPropia(client: Consultor, veterinarioId: string, consultaId: string): Promise<void> {
    if (!(await this.repo.esDelVeterinario(client, consultaId, veterinarioId))) {
      throw new NotFoundException(NO_ENCONTRADA);
    }
  }
}
