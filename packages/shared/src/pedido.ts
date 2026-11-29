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
  historial: CambioEstadoPedido[];
};
