import { HistoriaClinicaMascota } from './HistoriaClinicaMascota';

/** HU-017: historia clínica de una mascota (encabezado del tutor y la mascota, y sus atenciones). */
export default async function PaginaHistoriaClinica({
  params,
}: {
  params: Promise<{ mascotaId: string }>;
}) {
  const { mascotaId } = await params;
  return <HistoriaClinicaMascota mascotaId={mascotaId} />;
}
