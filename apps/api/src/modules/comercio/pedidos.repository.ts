import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import type {
  CrearPedido,
  CambioEstadoPedido,
  EstadoPedido,
  ItemPedidoTienda,
  PedidoDetalle,
  PedidoListado,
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

interface PedidoDetalleRow extends QueryResultRow {
  id: string;
  estado: EstadoPedido;
  total: number | string;
  creado_en: Date | string;
  items: ItemPedidoTienda[];
}

/** Consultas de pedidos dentro de la transacción del caso de uso. */
@Injectable()
export class PedidosRepository {
  async crearPedido(
    client: PoolClient,
    tutorId: string,
    datos: CrearPedido,
  ): Promise<PedidoConEstado> {
    const productoIds = datos.items.map((item) => item.productoId);
    const productos = await client.query<{ id: string; precio: string; stock: number }>(
      `SELECT id, precio::text, stock FROM producto
        WHERE aliado_id = $1 AND id = ANY($2::uuid[]) AND activo AND moderacion = 'PUBLICADO'
        ORDER BY id FOR UPDATE`,
      [datos.aliadoId, productoIds],
    );
    if (productos.rows.length !== datos.items.length) {
      throw new Error('PRODUCTO_NO_DISPONIBLE');
    }
    const porId = new Map(productos.rows.map((producto) => [producto.id, producto]));
    let total = 0;
    for (const item of datos.items) {
      const producto = porId.get(item.productoId)!;
      if (producto.stock < item.cantidad) throw new Error('STOCK_INSUFICIENTE');
      total += Number(producto.precio) * item.cantidad;
    }
    const pedido = await client.query<PedidoConEstado>(
      `INSERT INTO pedido (tutor_id, aliado_id, total) VALUES ($1, $2, $3) RETURNING id, estado`,
      [tutorId, datos.aliadoId, total],
    );
    for (const item of datos.items) {
      await client.query(
        `INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)`,
        [pedido.rows[0].id, item.productoId, item.cantidad, porId.get(item.productoId)!.precio],
      );
    }
    return pedido.rows[0];
  }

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

  async listarDelTutor(client: PoolClient, tutorId: string): Promise<PedidoListado[]> {
    return this.listarPorPropietario(client, 'd.tutor_id', tutorId);
  }

  async listarDeTienda(client: PoolClient, aliadoId: string): Promise<PedidoListadoTienda[]> {
    return this.listarPorPropietario(client, 'd.aliado_id', aliadoId);
  }

  async detalleParaTienda(
    client: PoolClient,
    pedidoId: string,
    aliadoId: string,
  ): Promise<PedidoDetalle | null> {
    return this.detallePorPropietario(client, pedidoId, 'p.aliado_id', aliadoId);
  }

  private async listarPorPropietario(
    client: PoolClient,
    columnaPropietario: 'd.tutor_id' | 'd.aliado_id',
    propietarioId: string,
  ): Promise<PedidoListado[]> {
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
        WHERE ${columnaPropietario} = $1
        GROUP BY d.id
        ORDER BY d.creado_en DESC, d.id`,
      [propietarioId],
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
  ): Promise<{ pedido: PedidoDetalle; historial: CambioEstadoPedido[] } | null> {
    const pedido = await this.detallePorPropietario(client, pedidoId, 'p.tutor_id', tutorId);
    if (!pedido) return null;

    const r = await client.query<HistorialPedidoRow>(
      `SELECT id AS historial_id, estado_anterior, estado_nuevo, cambiado_en, cambiado_por
         FROM historial_estado
        WHERE entidad = 'pedido' AND entidad_id = $1
        ORDER BY id`,
      [pedidoId],
    );
    return {
      pedido,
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

  private async detallePorPropietario(
    client: PoolClient,
    pedidoId: string,
    columnaPropietario: 'p.tutor_id' | 'p.aliado_id',
    propietarioId: string,
  ): Promise<PedidoDetalle | null> {
    const r = await client.query<PedidoDetalleRow>(
      `SELECT p.id, p.estado, p.total::float8 AS total, p.creado_en,
              COALESCE(
                json_agg(
                  json_build_object(
                    'productoId', i.producto_id,
                    'producto', pr.nombre,
                    'precioUnitario', i.precio_unitario::float8,
                    'cantidad', i.cantidad
                  ) ORDER BY i.id
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
              ) AS items
         FROM pedido p
         LEFT JOIN pedido_item i ON i.pedido_id = p.id
         LEFT JOIN producto pr ON pr.id = i.producto_id
        WHERE p.id = $1 AND ${columnaPropietario} = $2
        GROUP BY p.id`,
      [pedidoId, propietarioId],
    );
    const pedido = r.rows[0];
    if (!pedido) return null;

    return {
      id: pedido.id,
      estado: pedido.estado,
      total: Number(pedido.total),
      creadoEn: new Date(pedido.creado_en).toISOString(),
      items: pedido.items,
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
