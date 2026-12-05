import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  ESTADOS_CITA,
  MENSAJES_HORARIO_NO_DISPONIBLE,
  type CitaDetalle,
  type EstadoCita,
  type PendienteDeReserva,
  type ReservaConfirmada,
  type ResumenReserva,
} from '@veto/shared';
import type { PoolClient } from 'pg';
import { esErrorPg, PG } from '../../common/validacion';
import { DatabaseService } from '../../database/database.service';
import { AliadoConfirmacionService } from '../aliados/aliado-confirmacion.service';
import { AliadoEspeciesService } from '../aliados/aliado-especies.service';
import { AliadosService } from '../aliados/aliados.service';
import { VeterinariosService } from '../aliados/veterinarios.service';
import { CitasService } from '../citas/citas.service';
import type { ContextoCorreoCita } from '../citas/citas.service';
import { CorreoService, type DatosCitaCorreoHU051 } from '../identidad/correo.service';
import { MascotasService } from '../mascotas/mascotas.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { DisponibilidadService } from '../servicios/disponibilidad.service';
import { ServiciosService } from '../servicios/servicios.service';
import { conflictoDeReserva, errorDeCampo, errorDeHorario } from './errores';
import { SeleccionHorarioService } from './seleccion-horario.service';

const MS_MINUTO = 60_000;
const VIGENTES = ['PENDIENTE', 'AGENDADA'];

/**
 * HU-031: el tutor revisa los datos de su reserva y la confirma.
 *
 * - `resumen` muestra todo lo que se va a reservar y dice qué falta o ya no sirve, sin crear nada.
 * - `confirmar` vuelve a validar todo dentro de una transacción y crea la cita con la fecha, hora,
 *   mascota, servicio, aliado y motivo elegidos. El estado lo fija la base de datos según cómo el
 *   aliado confirma sus citas (AGENDADA o PENDIENTE); aquí solo se devuelve el que quedó.
 *
 * Sin duplicados: la confirmación bloquea la reserva en curso del tutor, así que un doble clic
 * espera a la primera y recibe la misma cita (`repetida: true`) en vez de crear otra. La base
 * también impide una cita igual (misma mascota, servicio y hora) y dos citas en el mismo espacio.
 */
@Injectable()
export class ReservaService {
  private readonly logger = new Logger(ReservaService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly seleccion: SeleccionHorarioService,
    private readonly servicios: ServiciosService,
    private readonly disponibilidad: DisponibilidadService,
    private readonly veterinarios: VeterinariosService,
    private readonly aliados: AliadosService,
    private readonly confirmacion: AliadoConfirmacionService,
    private readonly especies: AliadoEspeciesService,
    private readonly mascotas: MascotasService,
    private readonly citas: CitasService,
    private readonly correo: CorreoService,
    private readonly notificaciones: NotificacionesService,
  ) {}

  /** Datos principales de la reserva, el precio, el estado en que quedará y lo que falta. */
  async resumen(tutorId: string): Promise<ResumenReserva> {
    const seleccion = await this.seleccion.obtener(tutorId);
    const pendientes: PendienteDeReserva[] = [];

    const aliado = await this.aliados.obtenerPublico(seleccion.aliadoId).catch(() => null);
    const modo = await this.confirmacion.obtenerPublica(seleccion.aliadoId).catch(() => null);

    if (seleccion.citaId) {
      pendientes.push({ campo: 'reserva', mensaje: 'Esta reserva ya se confirmó' });
    } else if (!seleccion.vigente) {
      pendientes.push({
        campo: 'horario',
        mensaje: MENSAJES_HORARIO_NO_DISPONIBLE[seleccion.razon],
      });
    }

    let precio: number | null = null;
    if (!seleccion.mascotaId) {
      pendientes.push({ campo: 'mascotaId', mensaje: 'Elige la mascota para la cita' });
    } else {
      const mascota = await this.mascotas.obtener(tutorId, seleccion.mascotaId).catch(() => null);
      if (!mascota) {
        pendientes.push({
          campo: 'mascotaId',
          mensaje: 'La mascota elegida ya no está disponible',
        });
      } else if (
        !(await this.especies.atiendeEspecie(this.db, seleccion.aliadoId, mascota.especieId))
      ) {
        pendientes.push({
          campo: 'mascotaId',
          mensaje: `El aliado no atiende la especie de ${mascota.nombre} (${mascota.especie})`,
        });
      } else if (seleccion.vigente || seleccion.citaId) {
        precio = (
          await this.servicios.cotizarParaMascota(tutorId, seleccion.servicioId, mascota.id)
        ).precio;
      }
    }

    return {
      seleccion,
      aliadoNombre: aliado?.nombre ?? '',
      precio,
      estadoInicial: modo?.estadoInicialCita ?? null,
      listo: pendientes.length === 0,
      pendientes,
    };
  }

  /** Crea la cita con la reserva en curso, o devuelve la que ya se creó con ella. */
  async confirmar(tutorId: string): Promise<ReservaConfirmada> {
    const reserva = await this.db.withUser(tutorId, async (client) => {
      // Bloquea la reserva del tutor: dos confirmaciones a la vez se turnan
      const borrador = await this.citas.obtenerSeleccionParaReservar(client, tutorId);
      if (!borrador) {
        throw new NotFoundException('No hay una reserva en curso: elige fecha y hora primero');
      }

      // Doble clic o reintento: ya se creó la cita de esta reserva
      if (borrador.citaId) {
        const existente = await this.citas.detalle(client, borrador.citaId);
        if (existente && VIGENTES.includes(existente.estado)) {
          return { ...existente, repetida: true };
        }
        throw conflictoDeReserva(
          'YA_CONFIRMADA',
          'Esa reserva ya terminó: elige fecha y hora para hacer otra',
        );
      }

      // Campos requeridos
      if (!borrador.mascotaId) throw errorDeCampo('mascotaId', 'Elige la mascota para la cita');
      const mascota = await this.mascotas.buscarDelTutor(client, tutorId, borrador.mascotaId);
      if (!mascota) throw errorDeCampo('mascotaId', 'La mascota elegida ya no está disponible');

      // Disponibilidad: lo elegido sigue siendo un espacio libre del aliado
      const servicio = await this.servicios.buscarDisponibleParaReservar(
        client,
        borrador.servicioId,
      );
      const [veterinario] = servicio
        ? await this.veterinarios.paraReservar(client, borrador.aliadoId, borrador.veterinarioId)
        : [];
      if (!servicio || !veterinario) throw errorDeHorario('NO_DISPONIBLE');
      const inicio = new Date(borrador.inicio);
      const fin = new Date(inicio.getTime() + servicio.duracionMin * MS_MINUTO);
      if (fin.getTime() !== Date.parse(borrador.fin)) throw errorDeHorario('NO_DISPONIBLE');
      const razon = await this.disponibilidad.razonNoDisponible(client, {
        aliadoId: borrador.aliadoId,
        veterinarioId: veterinario.id,
        duracionMin: servicio.duracionMin,
        inicio,
      });
      if (razon) throw errorDeHorario(razon);

      if (!(await this.especies.atiendeEspecie(client, borrador.aliadoId, mascota.especieId))) {
        throw conflictoDeReserva(
          'ESPECIE_NO_ATENDIDA',
          `El aliado no atiende la especie de ${mascota.nombre} (${mascota.especie})`,
        );
      }

      // Una cita igual que ya tiene el tutor (misma mascota, servicio y hora)
      const igual = await this.citas.buscarVigenteIgual(client, {
        tutorId,
        mascotaId: mascota.id,
        servicioId: servicio.id,
        inicio: inicio.toISOString(),
      });
      if (igual) {
        throw conflictoDeReserva(
          'DUPLICADA',
          `Ya tienes una cita para ${mascota.nombre} en ese horario`,
          { citaId: igual },
        );
      }

      let citaId: string;
      try {
        citaId = await this.citas.crearCita(client, {
          tutorId,
          mascotaId: mascota.id,
          aliadoId: borrador.aliadoId,
          servicioId: servicio.id,
          veterinarioId: veterinario.id,
          inicio: inicio.toISOString(),
          fin: fin.toISOString(),
          motivo: borrador.motivo,
        });
      } catch (error) {
        // Otra reserva se llevó el espacio entre la comprobación y la inserción
        if (esErrorPg(error, PG.EXCLUSION)) throw errorDeHorario('OCUPADO');
        if (esErrorPg(error, PG.UNICO)) {
          throw conflictoDeReserva(
            'DUPLICADA',
            `Ya tienes una cita para ${mascota.nombre} en ese horario`,
          );
        }
        // Las demás reglas de la base (horario, bloqueo, especie, servicio) traen su propio mensaje
        if (esErrorPg(error, PG.CHECK)) {
          throw errorDeHorario('NO_DISPONIBLE', (error as Error).message);
        }
        throw error;
      }

      await this.citas.marcarSeleccionReservada(client, tutorId, citaId);
      const creada = await this.citas.detalle(client, citaId);
      if (!creada) throw new Error('La cita recién creada no se pudo leer');
      return { ...creada, repetida: false };
    });
    if (!reserva.repetida) await this.enviarCorreoReserva(tutorId, reserva);
    return reserva;
  }

  /**
   * Agenda del aliado o del veterinario (HU-032): sus citas, de la más reciente a la más antigua.
   * `?estado=` filtra por estado y `?limite=` (1 a 200, por defecto 100) acota la lista.
   */
  async agenda(usuarioId: string, query: unknown): Promise<CitaDetalle[]> {
    const { estado, limite } = (query ?? {}) as { estado?: string; limite?: string };
    if (estado && !(ESTADOS_CITA as readonly string[]).includes(estado)) {
      throw new BadRequestException('El estado de la cita no es válido');
    }
    const tope = limite === undefined ? 100 : Number(limite);
    if (!Number.isInteger(tope) || tope < 1 || tope > 200) {
      throw new BadRequestException('El límite debe ser un número entre 1 y 200');
    }
    return this.citas.agendaPara(this.db, usuarioId, {
      estado: (estado as EstadoCita | undefined) ?? null,
      limite: tope,
    });
  }

  /** HU-030: el detalle de una cita (con su motivo) para quien tiene permiso de verla. */
  async detalleDeCita(usuarioId: string, citaId: string): Promise<CitaDetalle> {
    const detalle = await this.citas.detalleVisiblePara(this.db, citaId, usuarioId);
    if (!detalle) throw new NotFoundException('La cita no existe');
    return detalle;
  }

  async cancelar(tutorId: string, citaId: string) {
    const resultado = await this.db.withUser(tutorId, async (client) => {
      const cancelada = await this.citas.cancelarCitaDelTutor(client, tutorId, citaId);

      if (!cancelada) {
        throw new NotFoundException(
          'La cita no existe, no pertenece al tutor o ya no se puede cancelar',
        );
      }

      await this.crearNotificacionCambioCita(client, citaId, 'CITA_CANCELADA');
      return { mensaje: 'Cita cancelada correctamente' };
    });
    await this.enviarCorreoCambioCita(tutorId, citaId, 'cancelación');
    return resultado;
  }

  async reprogramar(
    tutorId: string,
    citaId: string,
    datos: { inicio: string },
  ): Promise<CitaDetalle> {
    const resultado = await this.db.withUser(tutorId, async (client) => {
      // 1. Obtener y bloquear la cita original
      const cita = await this.citas.obtenerParaReprogramar(client, tutorId, citaId);

      if (!cita) {
        throw new NotFoundException('La cita no existe o ya no se puede reprogramar');
      }

      // 2. Validar que la fecha recibida sea válida
      const inicio = new Date(datos.inicio);

      if (Number.isNaN(inicio.getTime())) {
        throw new BadRequestException('La fecha de inicio no es válida');
      }

      const servicio = await this.servicios.buscarDisponibleParaReservar(client, cita.servicioId);

      if (!servicio) {
        throw errorDeHorario('NO_DISPONIBLE');
      }

      const [veterinario] = await this.veterinarios.paraReservar(
        client,
        cita.aliadoId,
        cita.veterinarioId,
      );

      if (!veterinario) {
        throw errorDeHorario('NO_DISPONIBLE');
      }

      const fin = new Date(inicio.getTime() + servicio.duracionMin * MS_MINUTO);

      const razon = await this.disponibilidad.razonNoDisponible(client, {
        aliadoId: cita.aliadoId,
        veterinarioId: veterinario.id,
        duracionMin: servicio.duracionMin,
        inicio,
        excluirCitaId: citaId,
      });

      if (razon) {
        throw errorDeHorario(razon);
      }

      const igual = await this.citas.buscarVigenteIgual(client, {
        tutorId,
        mascotaId: cita.mascotaId,
        servicioId: cita.servicioId,
        inicio: inicio.toISOString(),
        excluirCitaId: citaId,
      });

      if (igual && igual !== citaId) {
        throw conflictoDeReserva(
          'DUPLICADA',
          'Ya tienes una cita para esta mascota en ese horario',
          { citaId: igual },
        );
      }

      try {
        const actualizada = await this.citas.reprogramarCitaDelTutor(client, {
          tutorId,
          citaId,
          inicio: inicio.toISOString(),
          fin: fin.toISOString(),
        });

        if (!actualizada) {
          throw new NotFoundException('No fue posible reprogramar la cita');
        }
      } catch (error) {
        if (esErrorPg(error, PG.EXCLUSION)) {
          throw errorDeHorario('OCUPADO');
        }

        if (esErrorPg(error, PG.UNICO)) {
          throw conflictoDeReserva(
            'DUPLICADA',
            'Ya tienes una cita para esta mascota en ese horario',
          );
        }

        if (esErrorPg(error, PG.CHECK)) {
          throw errorDeHorario('NO_DISPONIBLE', (error as Error).message);
        }

        throw error;
      }

      const actualizada = await this.citas.detalle(client, citaId);

      if (!actualizada) {
        throw new Error('La cita reprogramada no se pudo consultar');
      }

      const cambioLaFecha = new Date(cita.inicio).toISOString() !== actualizada.inicio;
      if (cambioLaFecha) {
        await this.crearNotificacionCambioCita(client, citaId, 'CITA_REPROGRAMADA');
      }
      return { cita: actualizada, cambioLaFecha };
    });
    if (resultado.cambioLaFecha) {
      await this.enviarCorreoCambioCita(tutorId, citaId, 'reprogramación');
    }
    return resultado.cita;
  }

  private async enviarCorreoReserva(tutorId: string, reserva: ReservaConfirmada): Promise<void> {
    const contexto = await this.obtenerContextoCorreo(tutorId, reserva.id, 'reserva');
    if (!contexto) return;
    const datos = this.datosCorreo(contexto);

    if (reserva.estado === 'AGENDADA') {
      await this.correo.enviarConfirmacionCitaHU051(datos);
      return;
    }
    if (reserva.estado === 'PENDIENTE') {
      await this.correo.enviarRecepcionSolicitudCitaHU051(datos);
      await this.correo.enviarAvisoSolicitudCitaHU051(datos);
    }
  }

  private async enviarCorreoCambioCita(
    tutorId: string,
    citaId: string,
    evento: 'cancelación' | 'reprogramación',
  ): Promise<void> {
    const contexto = await this.obtenerContextoCorreo(tutorId, citaId, evento);
    if (!contexto) return;
    const datos = this.datosCorreo(contexto);
    if (evento === 'cancelación') {
      await this.correo.enviarCancelacionCitaHU051(datos, 'TUTOR');
    } else {
      await this.correo.enviarReprogramacionCitaHU051(datos, 'TUTOR');
    }
  }

  private async crearNotificacionCambioCita(
    client: PoolClient,
    citaId: string,
    tipo: 'CITA_CANCELADA' | 'CITA_REPROGRAMADA',
  ): Promise<void> {
    await client.query('SAVEPOINT contexto_notificacion_cita');
    let contexto: ContextoCorreoCita | null;
    try {
      contexto = await this.citas.contextoCorreo(client, citaId);
      await client.query('RELEASE SAVEPOINT contexto_notificacion_cita');
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT contexto_notificacion_cita');
      await client.query('RELEASE SAVEPOINT contexto_notificacion_cita');
      const codigo =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : error instanceof Error
            ? error.name
            : 'sin código';
      this.logger.error(`Notificación ${tipo} no preparada (${codigo})`);
      return;
    }

    if (!contexto?.administradorId) {
      this.logger.error(`Notificación ${tipo} no preparada (administrador no disponible)`);
      return;
    }

    const cita = `para ${contexto.mascotaNombre} con ${contexto.aliadoNombre}`;
    const mensaje =
      tipo === 'CITA_CANCELADA'
        ? `El tutor canceló la cita ${cita} (servicio: ${contexto.servicioNombre}).`
        : `La cita ${cita} fue reprogramada para el ${this.fechaHoraCita(contexto.inicio)} (servicio: ${contexto.servicioNombre}).`;

    await this.notificaciones.crearSinRomper(client, {
      usuarioId: contexto.administradorId,
      tipo,
      mensaje,
      referenciaId: citaId,
      eventoEntidad: 'cita',
    });
  }

  private fechaHoraCita(inicio: string): string {
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'America/Bogota',
    }).format(new Date(inicio));
  }

  private async obtenerContextoCorreo(
    tutorId: string,
    citaId: string,
    evento: string,
  ): Promise<ContextoCorreoCita | null> {
    try {
      const contexto = await this.db.withUser(tutorId, (client) =>
        this.citas.contextoCorreo(client, citaId),
      );
      if (!contexto)
        this.logger.error(`Correo HU-051 no preparado (${evento}; cita no disponible)`);
      return contexto;
    } catch (error) {
      const codigo =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : error instanceof Error
            ? error.name
            : 'sin código';
      this.logger.error(`Correo HU-051 no preparado (${evento}; ${codigo})`);
      return null;
    }
  }

  private datosCorreo(contexto: ContextoCorreoCita): DatosCitaCorreoHU051 {
    return {
      tutorNombre: contexto.tutorNombre,
      tutorCorreo: contexto.tutorCorreo,
      mascotaNombre: contexto.mascotaNombre,
      servicioNombre: contexto.servicioNombre,
      aliadoNombre: contexto.aliadoNombre,
      administradorCorreo: contexto.administradorCorreo,
      administradorNombre: contexto.administradorNombre,
      inicio: contexto.inicio,
    };
  }
}
