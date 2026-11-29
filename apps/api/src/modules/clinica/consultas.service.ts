import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AgregarFotoConsulta,
  CrearConsulta,
  ConsultaDetalle,
  FotoConsulta,
  ListarConsultas,
  PaginaConsultas,
  RegistrarAnamnesis,
  RegistrarPlanClinico,
} from '@veto/shared';
import { DatabaseService, type Consultor } from '../../database/database.service';
import { esErrorPg, PG } from '../../common/validacion';
import { CitasService } from '../citas/citas.service';
import { ConsultasRepository } from './consultas.repository';

const NO_ENCONTRADA = 'La consulta no existe o no está asignada a ti';

@Injectable()
export class ConsultasService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: ConsultasRepository,
    private readonly citas: CitasService,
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
