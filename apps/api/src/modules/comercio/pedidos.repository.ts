import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import type {
  CambioEstadoPedido,
  EstadoPedido,
  ItemPedidoTienda,
  PedidoListadoTienda,
} from '@veto/shared';

export interface PedidoConEstado extends QueryResultRow {
  id: string;
  estado: EstadoPedido;
}

interface PedidoBloqueado extends PedidoConEstado {
  tutor_id: string;
}

export interface PedidoParaCancelar extends PedidoConEstado {
  tienda_usuario_id: string;
  tienda_usuario_nombre: string;
  tienda_usuario_correo: string;
  tienda_nombre: string;
}

interface HistorialPedidoRow extends QueryResultRow {
  historial_id: string | null;
  estado_anterior: EstadoPedido | null;
  estado_nuevo: EstadoPedido | null;
  cambiado_en: Date | string | null;
  cambiado_por: string | null;
}

interface PedidoListadoRow extends QueryResultRow {
  id: string;
  estado: EstadoPedido;
  creado_en: Date | string;
  items: ItemPedidoTienda[];
}

/** Consultas de pedidos dentro de la transacción del caso de uso. */
@Injectable()
export class PedidosRepository {
  async bloquearParaCancelacion(
    client: PoolClient,
    pedidoId: string,
    tutorId: string,
  ): Promise<PedidoParaCancelar | null> {
    const r = await client.query<PedidoParaCancelar>(
      `SELECT p.id, p.estado,
              u.id AS tienda_usuario_id, u.nombre AS tienda_usuario_nombre,
              u.correo AS tienda_usuario_correo, a.nombre AS tienda_nombre
         FROM pedido p
         JOIN aliado a ON a.id = p.aliado_id
         JOIN usuario u ON u.id = a.usuario_id
        WHERE p.id = $1 AND p.tutor_id = $2
        FOR UPDATE OF p`,
      [pedidoId, tutorId],
    );
    return r.rows[0] ?? null;
  }

  async cancelarPedido(
    client: PoolClient,
    pedidoId: string,
    tutorId: string,
  ): Promise<PedidoConEstado | null> {
    const r = await client.query<PedidoConEstado>(
      `UPDATE pedido
          SET estado = 'CANCELADO'
        WHERE id = $1 AND tutor_id = $2 AND estado IN ('PENDIENTE', 'CONFIRMADO')
       RETURNING id, estado`,
      [pedidoId, tutorId],
    );
    return r.rows[0] ?? null;
  }

  async listarDeTienda(client: PoolClient, aliadoId: string): Promise<PedidoListadoTienda[]> {
    const r = await client.query<PedidoListadoRow>(
      `SELECT d.id, d.estado, d.creado_en,
              COALESCE(
                json_agg(
                  json_build_object(
                    'productoId', i.producto_id,
                    'producto', p.nombre,
                    'precioUnitario', i.precio_unitario::float8,
                    'cantidad', i.cantidad
                  ) ORDER BY i.id
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
              ) AS items
         FROM pedido d
         LEFT JOIN pedido_item i ON i.pedido_id = d.id
         LEFT JOIN producto p ON p.id = i.producto_id
        WHERE d.aliado_id = $1
        GROUP BY d.id
        ORDER BY d.creado_en DESC, d.id`,
      [aliadoId],
    );
    return r.rows.map((pedido) => ({
      id: pedido.id,
      estado: pedido.estado,
      creadoEn: new Date(pedido.creado_en).toISOString(),
      items: pedido.items,
    }));
  }

  async detalleParaTutor(
    client: PoolClient,
    pedidoId: string,
    tutorId: string,
  ): Promise<{ pedido: PedidoConEstado; historial: CambioEstadoPedido[] } | null> {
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
