import { SolicitudAdopcion } from './SolicitudAdopcion';

/** Formulario de adopción por pasos (HU-090). */
export default async function PaginaSolicitud({
  params,
}: {
  params: Promise<{ mascotaId: string }>;
}) {
  const { mascotaId } = await params;
  return <SolicitudAdopcion mascotaId={mascotaId} />;
}
