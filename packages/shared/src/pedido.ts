import { z } from 'zod';
import { ESTADOS_PEDIDO } from './enums';

/** Estado destino solicitado para una transición de pedido. */
export const cambiarEstadoPedidoSchema = z.object({
  estado: z.enum(ESTADOS_PEDIDO, { error: 'El estado del pedido no es válido' }),
});
export type CambiarEstadoPedido = z.infer<typeof cambiarEstadoPedidoSchema>;
