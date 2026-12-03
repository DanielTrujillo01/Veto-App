import { z } from 'zod';
import { ESTADOS_PEDIDO } from './enums';

/** Datos del carrito que el servidor vuelve a validar antes de crear el pedido. */
export const crearPedidoSchema = z.object({
  aliadoId: z.uuid(),
  items: z
    .array(z.object({ productoId: z.uuid(), cantidad: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50)
    .refine((items) => new Set(items.map((item) => item.productoId)).size === items.length, {
      message: 'No repitas productos en el pedido',
    }),
});
export type CrearPedido = z.infer<typeof crearPedidoSchema>;

/** Estado destino solicitado para una transición de pedido. */
export const cambiarEstadoPedidoSchema = z.object({
  estado: z.enum(ESTADOS_PEDIDO, { error: 'El estado del pedido no es válido' }),
});
export type CambiarEstadoPedido = z.infer<typeof cambiarEstadoPedidoSchema>;

export type CambioEstadoPedido = {
  estadoAnterior: (typeof ESTADOS_PEDIDO)[number] | null;
  estadoNuevo: (typeof ESTADOS_PEDIDO)[number];
  cambiadoEn: string;
  cambiadoPor: string | null;
};

export type EstadoPedidoTutor = {
  id: string;
  estado: (typeof ESTADOS_PEDIDO)[number];
  total: number;
  creadoEn: string;
  items: ItemPedidoTienda[];
  historial: CambioEstadoPedido[];
};

export type ItemPedidoTienda = {
  productoId: string;
  producto: string;
  precioUnitario: number;
  cantidad: number;
};

export type PedidoListado = {
  id: string;
  estado: (typeof ESTADOS_PEDIDO)[number];
  creadoEn: string;
  items: ItemPedidoTienda[];
};

/** Alias conservado para el contrato existente de HU-048-II. */
export type PedidoListadoTienda = PedidoListado;

export type PedidoDetalle = PedidoListado & {
  total: number;
};
