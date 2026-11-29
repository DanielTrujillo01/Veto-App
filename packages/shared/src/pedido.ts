import { z } from 'zod';
import { ESTADOS_PEDIDO } from './enums';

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
