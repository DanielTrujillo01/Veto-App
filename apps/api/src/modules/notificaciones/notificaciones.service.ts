import { Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService, type Consultor } from '../../database/database.service';

/** Tipos de notificación que se generan en los eventos cubiertos por el backend. */
export type TipoDeNotificacion =
  | 'CITA_ACEPTADA'
  | 'CITA_RECHAZADA'
  | 'CITA_CANCELADA'
  | 'CITA_REPROGRAMADA'
  | 'CITA_RECORDATORIO'
  | 'CITA_FINALIZADA'
  | 'CITA_NO_ASISTIO'
  | 'PEDIDO_ESTADO'
  | 'PEDIDO_CANCELADO';

export type NuevaNotificacion = {
  usuarioId: string;
  tipo: TipoDeNotificacion;
  mensaje: string;
  referenciaId: string;
  eventoEntidad: 'cita' | 'pedido';
};

export type NuevoRecordatorioCita = {
  usuarioId: string;
  citaId: string;
  inicio: string;
  mensaje: string;
};

export type NotificacionPropia = {
  id: string;
  tipo: string;
  mensaje: string;
  referenciaId: string | null;
  creadaEn: string;
};

/**
 * Notificaciones internas de la aplicación (tabla `notificacion`). Otros módulos las crean a
 * través de este servicio; HU-052 permite consultar las propias y HU-054 gestionará su lectura.
 */
@Injectable()
export class NotificacionesService {
  private readonly logger = new Logger(NotificacionesService.name);

  constructor(private readonly db: DatabaseService) {}

  async listarPropias(usuarioId: string): Promise<{ notificaciones: NotificacionPropia[] }> {
    return this.db.withUser(usuarioId, async (client) => {
      const resultado = await client.query<{
        id: string;
        tipo: string;
        mensaje: string;
        referencia_id: string | null;
        creado_en: Date | string;
      }>(
        `SELECT id, tipo, mensaje, referencia_id, creado_en
           FROM notificacion
          WHERE usuario_id = $1
          ORDER BY creado_en DESC, id DESC`,
        [usuarioId],
      );
      return {
        notificaciones: resultado.rows.map((fila) => ({
          id: fila.id,
          tipo: fila.tipo,
          mensaje: fila.mensaje,
          referenciaId: fila.referencia_id,
          creadaEn: new Date(fila.creado_en).toISOString(),
        })),
      };
    });
  }

  /**
   * Resuelve la transición recién escrita y guarda el aviso de forma idempotente. El savepoint
   * protege también la lectura del historial: un error al preparar el aviso no aborta el evento.
   */
  async crearSinRomper(client: PoolClient, datos: NuevaNotificacion): Promise<boolean> {
    await client.query('SAVEPOINT notificacion');
    try {
      const evento = await client.query<{ evento_id: string }>(
        `SELECT id::text AS evento_id
           FROM historial_estado
          WHERE entidad = $1 AND entidad_id = $2
          ORDER BY id DESC
          LIMIT 1`,
        [datos.eventoEntidad, datos.referenciaId],
      );
      const eventoId = evento.rows[0]?.evento_id;
      if (!eventoId) throw new Error('No se encontró el evento de origen en el historial');

      await this.insertar(client, datos, `historial_estado:${eventoId}`);
      await client.query('RELEASE SAVEPOINT notificacion');
      return true;
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT notificacion');
      this.logger.error(
        `No se pudo crear la notificación ${datos.tipo} para ${datos.usuarioId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  async crearRecordatorioCita(client: Consultor, datos: NuevoRecordatorioCita): Promise<void> {
    const eventoClave = `recordatorio_cita:${datos.citaId}:inicio:${datos.inicio}`;
    await this.insertar(
      client,
      {
        usuarioId: datos.usuarioId,
        tipo: 'CITA_RECORDATORIO',
        mensaje: datos.mensaje,
        referenciaId: datos.citaId,
      },
      eventoClave,
    );
  }

  private async insertar(
    client: Consultor,
    datos: Pick<NuevaNotificacion, 'usuarioId' | 'tipo' | 'mensaje' | 'referenciaId'>,
    eventoClave: string,
  ): Promise<void> {
    await client.query(
      `INSERT INTO notificacion (usuario_id, tipo, mensaje, referencia_id, evento_clave)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (usuario_id, evento_clave) DO NOTHING`,
      [datos.usuarioId, datos.tipo, datos.mensaje, datos.referenciaId, eventoClave],
    );
  }
}
