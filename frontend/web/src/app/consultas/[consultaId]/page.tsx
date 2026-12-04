import { ConsultaClinica } from './ConsultaClinica';

/** Espacio de la consulta del veterinario (HU-037 a HU-042). */
export default async function PaginaConsulta({
  params,
}: {
  params: Promise<{ consultaId: string }>;
}) {
  const { consultaId } = await params;
  return <ConsultaClinica consultaId={consultaId} />;
}
