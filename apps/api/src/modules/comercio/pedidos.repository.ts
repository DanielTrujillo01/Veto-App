import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import type { EstadoPedido } from '@veto/shared';

export interface PedidoConEstado extends QueryResultRow {
  id: string;
  estado: EstadoPedido;
}

/** Consultas de escritura de pedidos, siempre dentro de la transacción del caso de uso. */
@Injectable()
export class PedidosRepository {
  async bloquearParaCambio(
    client: PoolClient,
    pedidoId: string,
    aliadoId: string,
  ): Promise<PedidoConEstado | null> {
    const r = await client.query<PedidoConEstado>(
      `SELECT id, estado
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
