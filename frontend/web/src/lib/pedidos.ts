import type { EstadoPedido, ItemPedidoTienda } from '@veto/shared';

/** Texto y tono de cada estado del pedido (HU-047 a HU-050), igual que ESTADO_CITA. */
export const ESTADO_PEDIDO: Record<
  EstadoPedido,
  { texto: string; tono: 'success' | 'warning' | 'error' | 'info' | 'neutral' }
> = {
  PENDIENTE: { texto: 'Pendiente', tono: 'warning' },
  CONFIRMADO: { texto: 'Confirmado', tono: 'info' },
  DESPACHADO: { texto: 'Despachado', tono: 'info' },
  ENTREGADO: { texto: 'Entregado', tono: 'success' },
  CANCELADO: { texto: 'Cancelado', tono: 'neutral' },
};

/** Siguiente estado que la tienda puede aplicar (HU-047). La cancelación es del tutor (HU-049). */
export const SIGUIENTE_ESTADO_TIENDA: Partial<
  Record<EstadoPedido, { estado: EstadoPedido; accion: string }>
> = {
  PENDIENTE: { estado: 'CONFIRMADO', accion: 'Confirmar pedido' },
  CONFIRMADO: { estado: 'DESPACHADO', accion: 'Marcar como despachado' },
  DESPACHADO: { estado: 'ENTREGADO', accion: 'Marcar como entregado' },
};

/** El tutor solo cancela antes del despacho (HU-049). */
export const ESTADOS_CANCELABLES: readonly EstadoPedido[] = ['PENDIENTE', 'CONFIRMADO'];

export function totalDeItems(items: ItemPedidoTienda[]): number {
  return items.reduce((suma, item) => suma + item.precioUnitario * item.cantidad, 0);
}

export function resumenDeItems(items: ItemPedidoTienda[]): string {
  const unidades = items.reduce((suma, item) => suma + item.cantidad, 0);
  const primero = items[0]?.producto ?? 'Pedido';
  const resto = items.length - 1;
  return `${primero}${resto > 0 ? ` y ${resto} producto${resto === 1 ? '' : 's'} más` : ''} · ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}`;
}

/** Referencia corta y legible del pedido (los 8 primeros caracteres del UUID). */
export const referenciaPedido = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;
