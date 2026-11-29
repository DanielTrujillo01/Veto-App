import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import type { CambioEstadoPedido, EstadoPedido } from '@veto/shared';

export interface PedidoConEstado extends QueryResultRow {
  id: string;
  estado: EstadoPedido;
}

interface PedidoBloqueado extends PedidoConEstado {
  tutor_id: string;
}

interface HistorialPedidoRow extends QueryResultRow {
  historial_id: string | null;
  estado_anterior: EstadoPedido | null;
  estado_nuevo: EstadoPedido | null;
  cambiado_en: Date | string | null;
  cambiado_por: string | null;
}

/** Consultas de pedidos dentro de la transacción del caso de uso. */
@Injectable()
export class PedidosRepository {
  async detalleParaTutor(
    client: PoolClient,
    pedidoId: string,
    tutorId: string,
  ): Promise<
    { pedido: PedidoConEstado; historial: CambioEstadoPedido[] } | null
  > {
    const r = await client.query<PedidoConEstado & HistorialPedidoRow>(
      `SELECT p.id, p.estado,
              h.id AS historial_id, h.estado_anterior, h.estado_nuevo,
              h.cambiado_en, h.cambiado_por
         FROM pedido p
         LEFT JOIN historial_estado h
           ON h.entidad = 'pedido' AND h.entidad_id = p.id
        WHERE p.id = $1 AND p.tutor_id = $2
        ORDER BY h.id`,
      [pedidoId, tutorId],
    );
    if (r.rows.length === 0) return null;

    const { id, estado } = r.rows[0];
    return {
      pedido: { id, estado },
      historial: r.rows
        .filter((row) => row.historial_id !== null)
        .map((row) => ({
          estadoAnterior: row.estado_anterior,
          estadoNuevo: row.estado_nuevo as EstadoPedido,
          cambiadoEn: new Date(row.cambiado_en as Date | string).toISOString(),
          cambiadoPor: row.cambiado_por,
        })),
    };
  }

  async bloquearParaCambio(
    client: PoolClient,
    pedidoId: string,
    aliadoId: string,
  ): Promise<PedidoBloqueado | null> {
    const r = await client.query<PedidoBloqueado>(
      `SELECT id, estado, tutor_id
         FROM pedido
        WHERE id = $1 AND aliado_id = $2
        FOR UPDATE`,
      [pedidoId, aliadoId],
    );
    return r.rows[0] ?? null;
  }

  async cambiarEstado(
    client: PoolClient,
    pedidoId: string,
    aliadoId: string,
    estado: EstadoPedido,
  ): Promise<PedidoConEstado | null> {
    const r = await client.query<PedidoConEstado>(
      `UPDATE pedido
          SET estado = $3
        WHERE id = $1 AND aliado_id = $2
       RETURNING id, estado`,
      [pedidoId, aliadoId, estado],
    );
    return r.rows[0] ?? null;
  }
}
