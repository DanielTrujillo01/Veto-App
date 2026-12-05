import { DetallePedido } from './DetallePedido';

/** Detalle e historial de un pedido del tutor (HU-048-I, HU-050) y su cancelación (HU-049). */
export default async function PaginaPedido({
  params,
  searchParams,
}: {
  params: Promise<{ pedidoId: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { pedidoId } = await params;
  const { nuevo } = await searchParams;
  return <DetallePedido pedidoId={pedidoId} recienCreado={nuevo === '1'} />;
}
