import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  EstadoCita,
  GuardarRegistroClinico,
  HistoriaClinica,
  HistorialMascota,
  RegistroClinico,
  RegistroClinicoDeCita,
} from '@veto/shared';
import { esErrorPg, PG } from '../../common/validacion';
import { DatabaseService } from '../../database/database.service';
import { AliadosService } from '../aliados/aliados.service';
import { VeterinariosService } from '../aliados/veterinarios.service';
import { CitasService } from '../citas/citas.service';
import { MascotasService } from '../mascotas/mascotas.service';
import { HistoriaClinicaRepository } from './historia-clinica.repository';

const CITA_NO_ENCONTRADA = {
  codigo: 'CITA_NO_ENCONTRADA',
  message: 'La cita no existe o no la atiendes',
};
const REGISTRO_NO_ENCONTRADO = {
  codigo: 'REGISTRO_NO_ENCONTRADO',
  message: 'Esta cita todavía no tiene registro clínico',
};
const MASCOTA_NO_ENCONTRADA = {
  codigo: 'MASCOTA_NO_ENCONTRADA',
  message: 'La mascota no existe o no tienes acceso a su historia clínica',
};

const TEXTO_ESTADO: Record<EstadoCita, string> = {
  PENDIENTE: 'pendiente',
  AGENDADA: 'agendada',
  FINALIZADA: 'finalizada',
  NO_ASISTIO: 'en la que la mascota no asistió',
  CANCELADA: 'cancelada',
};

function errorDeCampo(campo: string, mensaje: string) {
  return new BadRequestException({
    message: 'Revisa los datos ingresados',
    errores: { [campo]: mensaje },
  });
}

type Cita = NonNullable<Awaited<ReturnType<CitasService['paraRegistroClinico']>>>;
type Contexto = { cita: Cita; esAdministrador: boolean; veterinarioPropioId: string | null };

/** Por qué todavía no se puede generar el registro de esta cita (null si se puede). */
function motivoNoCrear(cita: Cita): string | null {
  if (cita.estado === 'PENDIENTE') return 'La cita está pendiente de aceptación';
  if (cita.estado !== 'AGENDADA' && cita.estado !== 'FINALIZADA') {
    return `No se registra historia clínica de una cita ${TEXTO_ESTADO[cita.estado]}`;
  }
  if (!cita.yaOcurrio) {
    return 'La cita todavía no empieza: podrás generar el registro desde su fecha y hora';
  }
  return null;
}

/**
 * HU-017 (con la anamnesis de HU-037): el registro clínico de cada cita y la historia clínica de
 * la mascota.
 *
 * - Generan el registro el administrador del aliado de la cita (eligiendo al veterinario
 *   responsable) o un veterinario activo de ese aliado (que queda como responsable).
 * - Lo editan o cierran, mientras está abierto, el responsable o el administrador. El
 *   administrador puede cambiar al responsable. Cerrado ya no cambia (correcciones: HU-042).
 * - La historia clínica la ven el tutor y quien atiende a la mascota (aliado con una cita no
 *   cancelada con ella). El tutor solo ve los registros ya cerrados.
 *
 * Toda escritura va en una transacción a nombre del usuario (`withUser`): la base guarda quién
 * generó, modificó y cerró cada registro.
 */
@Injectable()
export class HistoriaClinicaService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: HistoriaClinicaRepository,
    private readonly citas: CitasService,
    private readonly aliados: AliadosService,
    private readonly veterinarios: VeterinariosService,
    private readonly mascotas: MascotasService,
  ) {}

  /** Lo que ve quien atiende la cita: el registro (si existe), sus permisos y los veterinarios. */
  async obtenerDeCita(usuarioId: string, citaId: string): Promise<RegistroClinicoDeCita> {
    return this.db.withUser(usuarioId, async (client) => {
      const { cita, esAdministrador, veterinarioPropioId } = await this.contexto(
        client,
        usuarioId,
        citaId,
      );
      const registro = await this.repo.buscarPorCita(client, citaId);
      const noCrear = registro ? null : motivoNoCrear(cita);
      return {
        registro,
        permisos: {
          crear: !registro && noCrear === null,
          editar:
            registro?.estado === 'ABIERTA' &&
            (esAdministrador || registro.responsable.id === veterinarioPropioId),
          elegirResponsable: esAdministrador,
        },
        motivoNoCrear: noCrear,
        veterinarios: esAdministrador
          ? await this.veterinarios.paraReservar(client, cita.aliadoId)
          : [],
        veterinarioSugeridoId: cita.veterinarioId,
      };
    });
  }

  /**
   * Genera el registro clínico de la cita. Si ya existe (doble clic o reintento) devuelve el que
   * hay, sin cambiarlo, con `creado: false`.
   */
  async crear(
    usuarioId: string,
    citaId: string,
    datos: GuardarRegistroClinico,
  ): Promise<{ registro: RegistroClinico; creado: boolean }> {
    return this.db.withUser(usuarioId, async (client) => {
      const ctx = await this.contexto(client, usuarioId, citaId, true);
      const existente = await this.repo.buscarPorCita(client, citaId);
      if (existente) return { registro: existente, creado: false };

      const noCrear = motivoNoCrear(ctx.cita);
      if (noCrear) {
        if (ctx.cita.estado === 'AGENDADA') {
          throw new UnprocessableEntityException({ codigo: 'CITA_NO_INICIADA', message: noCrear });
        }
        throw new ConflictException({
          codigo: 'ESTADO_CITA_INVALIDO',
          message: noCrear,
          estadoActual: ctx.cita.estado,
        });
      }

      const veterinarioId = await this.responsable(client, ctx, datos.veterinarioId);
      await this.traducirErrores(() =>
        this.repo.insertar(client, {
          ...datos,
          citaId,
          mascotaId: ctx.cita.mascotaId,
          veterinarioId,
        }),
      );
      return { registro: (await this.repo.buscarPorCita(client, citaId))!, creado: true };
    });
  }

  /** Edita la anamnesis (y, si es el administrador, el responsable) de un registro abierto. */
  async actualizar(
    usuarioId: string,
    citaId: string,
    datos: GuardarRegistroClinico,
  ): Promise<RegistroClinico> {
    return this.db.withUser(usuarioId, async (client) => {
      const ctx = await this.contexto(client, usuarioId, citaId);
      const registro = await this.editable(client, ctx, citaId);
      const veterinarioId =
        datos.veterinarioId && datos.veterinarioId !== registro.responsable.id
          ? await this.responsable(client, ctx, datos.veterinarioId)
          : registro.responsable.id;
      await this.traducirErrores(() =>
        this.repo.actualizar(client, registro.id, { ...datos, veterinarioId }),
      );
      return (await this.repo.buscarPorCita(client, citaId))!;
    });
  }

  /** Cierra el registro: se conservan el responsable, la fecha y quién lo cerró. */
  async cerrar(usuarioId: string, citaId: string): Promise<RegistroClinico> {
    return this.db.withUser(usuarioId, async (client) => {
      const ctx = await this.contexto(client, usuarioId, citaId);
      const registro = await this.editable(client, ctx, citaId);
      await this.repo.cerrar(client, registro.id, usuarioId);
      return (await this.repo.buscarPorCita(client, citaId))!;
    });
  }

  /**
   * Historia clínica completa: encabezado (mascota y tutor) y atenciones finalizadas, de la más
   * reciente a la más antigua, cada una con su registro clínico. El tutor solo ve los registros
   * cerrados; quien atiende a la mascota los ve todos.
   */
  async historiaClinica(usuarioId: string, mascotaId: string): Promise<HistoriaClinica> {
    return this.db.withUser(usuarioId, async (client) => {
      const atiende = await this.citas.atiendeMascota(client, mascotaId, usuarioId);
      const esTutor =
        !atiende && (await this.mascotas.perteneceAlTutor(client, mascotaId, usuarioId));
      if (!atiende && !esTutor) throw new NotFoundException(MASCOTA_NO_ENCONTRADA);

      const encabezado = await this.repo.encabezado(client, mascotaId);
      if (!encabezado) throw new NotFoundException(MASCOTA_NO_ENCONTRADA);
      const registros = new Map(
        (await this.repo.registrosDeMascota(client, mascotaId))
          .filter((r) => atiende || r.estado === 'CERRADA')
          .map((r) => [r.citaId, r]),
      );
      const atenciones = (await this.repo.atenciones(client, mascotaId)).map((a) => {
        const registro = registros.get(a.citaId) ?? null;
        return { ...a, registro };
      });
      return { ...encabezado, atenciones };
    });
  }

  /**
   * HU-011: historial de una mascota para su tutor. Cada cita ya cerrada (finalizada, no asistió
   * o cancelada) con su fecha y estado; las finalizadas con sus recomendaciones y su registro
   * clínico, este último solo si ya está cerrado. Si la mascota no es del tutor: 404.
   */
  async historialDelTutor(tutorId: string, mascotaId: string): Promise<HistorialMascota> {
    return this.db.withUser(tutorId, async (client) => {
      if (!(await this.mascotas.perteneceAlTutor(client, mascotaId, tutorId))) {
        throw new NotFoundException(MASCOTA_NO_ENCONTRADA);
      }
      const encabezado = await this.repo.encabezado(client, mascotaId);
      if (!encabezado) throw new NotFoundException(MASCOTA_NO_ENCONTRADA);
      const registros = new Map(
        (await this.repo.registrosDeMascota(client, mascotaId)).map((r) => [r.citaId, r]),
      );
      const eventos = (await this.repo.eventos(client, mascotaId)).map((evento) => {
        const registro = registros.get(evento.citaId);
        return {
          ...evento,
          registro: registro?.estado === 'CERRADA' ? registro : null,
          registroEnElaboracion: registro?.estado === 'ABIERTA',
        };
      });
      const { id, nombre, especie } = encabezado.mascota;
      return { mascota: { id, nombre, especie }, eventos };
    });
  }

  /** La cita y el papel del usuario en su aliado; 404 si no la atiende (no se revela que existe). */
  private async contexto(
    client: PoolClient,
    usuarioId: string,
    citaId: string,
    bloquear = false,
  ): Promise<Contexto> {
    const cita = await this.citas.paraRegistroClinico(client, citaId, bloquear);
    if (!cita) throw new NotFoundException(CITA_NO_ENCONTRADA);
    const esAdministrador = await this.aliados.esAdministrador(client, cita.aliadoId, usuarioId);
    const veterinario = await this.veterinarios.sesionDe(usuarioId);
    const veterinarioPropioId =
      veterinario?.activo && veterinario.aliadoId === cita.aliadoId ? veterinario.id : null;
    if (!esAdministrador && !veterinarioPropioId) throw new NotFoundException(CITA_NO_ENCONTRADA);
    return { cita, esAdministrador, veterinarioPropioId };
  }

  /** El registro abierto de la cita, si el usuario puede modificarlo. */
  private async editable(client: PoolClient, ctx: Contexto, citaId: string) {
    const registro = await this.repo.buscarPorCita(client, citaId, true);
    if (!registro) throw new NotFoundException(REGISTRO_NO_ENCONTRADO);
    if (registro.estado === 'CERRADA') {
      throw new ConflictException({
        codigo: 'REGISTRO_CERRADO',
        message: 'El registro clínico está cerrado y ya no se puede modificar',
      });
    }
    if (!ctx.esAdministrador && registro.responsable.id !== ctx.veterinarioPropioId) {
      throw new ForbiddenException({
        codigo: 'SIN_PERMISOS_REGISTRO',
        message:
          'Solo el veterinario responsable o el administrador pueden modificar este registro',
      });
    }
    return registro;
  }

  /**
   * El veterinario responsable. Si no se elige, es quien hace la petición (debe ser veterinario
   * del aliado). Solo el administrador puede elegir a otro, y debe ser un veterinario activo del
   * aliado de la cita.
   */
  private async responsable(
    client: PoolClient,
    ctx: Contexto,
    elegido: string | undefined,
  ): Promise<string> {
    if (!elegido) {
      if (ctx.veterinarioPropioId) return ctx.veterinarioPropioId;
      throw errorDeCampo('veterinarioId', 'Elige al veterinario responsable');
    }
    if (elegido === ctx.veterinarioPropioId) return elegido;
    if (!ctx.esAdministrador) {
      throw new ForbiddenException({
        codigo: 'SIN_PERMISOS_REGISTRO',
        message: 'Solo el administrador del aliado puede elegir a otro veterinario responsable',
      });
    }
    const [valido] = await this.veterinarios.paraReservar(client, ctx.cita.aliadoId, elegido);
    if (!valido) {
      throw errorDeCampo('veterinarioId', 'Elige un veterinario activo de este aliado');
    }
    return elegido;
  }

  private async traducirErrores<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      // Reglas que la base vuelve a aplicar (fn_consulta_validar, fn_consulta_inmutable)
      if (esErrorPg(error, PG.CHECK) || esErrorPg(error, '55000')) {
        throw new ConflictException({
          codigo: 'REGISTRO_NO_PERMITIDO',
          message: error instanceof Error ? error.message : 'No se pudo guardar el registro',
        });
      }
      throw error;
    }
  }
}
