import { HistorialMascota } from './HistorialMascota';

/** HU-011: historial de una mascota para su tutor. */
export default async function PaginaHistorial({
  params,
}: {
  params: Promise<{ mascotaId: string }>;
}) {
  const { mascotaId } = await params;
  return <HistorialMascota mascotaId={mascotaId} />;
}
