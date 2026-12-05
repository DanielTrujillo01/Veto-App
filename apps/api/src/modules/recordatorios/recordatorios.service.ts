import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CitasService } from '../citas/citas.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';

const INTERVALO_REVISION_MS = 15 * 60 * 1000;

@Injectable()
export class RecordatoriosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecordatoriosService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private enEjecucion = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly citas: CitasService,
    private readonly notificaciones: NotificacionesService,
  ) {}

  onModuleInit(): void {
    void this.revisar();
    this.timer = setInterval(() => void this.revisar(), INTERVALO_REVISION_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async revisar(): Promise<void> {
    if (this.enEjecucion) return;
    this.enEjecucion = true;

    try {
      const citas = await this.citas.listarCitasParaRecordatorio();

      for (const cita of citas) {
        const destinatarios = new Set([cita.tutor_id, cita.administrador_id]);
        const mensaje = `Tienes una cita agendada para el ${this.fechaHora(cita.inicio)}.`;

        for (const usuarioId of destinatarios) {
          try {
            await this.db.withUser(usuarioId, async (client) => {
              const vigente = await this.citas.bloquearParaRecordatorio(client, {
                citaId: cita.cita_id,
                inicio: cita.inicio,
                usuarioId,
              });
              if (!vigente) return;

              await this.notificaciones.crearRecordatorioCita(client, {
                usuarioId,
                citaId: cita.cita_id,
                inicio: cita.inicio,
                mensaje,
              });
            });
          } catch (error) {
            this.logger.error(
              `Falló el recordatorio HU-053 para la cita ${cita.cita_id} y el usuario ${usuarioId}: ${
                error instanceof Error ? error.message : String(error)
              }`,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(
        `Falló la revisión de recordatorios HU-053: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.enEjecucion = false;
    }
  }

  private fechaHora(inicio: string): string {
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'America/Bogota',
    }).format(new Date(inicio));
  }
}
