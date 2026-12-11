'use client';

import { useRouter } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import { IconoCasa } from '@/components/ui/iconos';
import { ResenasRecibidas } from './ResenasRecibidas';

export default function Hu064DemoPage() {
  const router = useRouter();

  return (
    <PanelShell
      grupos={[
        {
          nombre: 'Panel',
          items: [
            {
              id: 'resumen',
              etiqueta: 'Resumen',
              icono: <IconoCasa tamano={18} />,
              activo: false,
              alHacerClic: () => router.push('/panel/aliado'),
            },
          ],
        },
        {
          nombre: 'Reputación',
          items: [
            {
              id: 'resenas',
              etiqueta: 'Reseñas recibidas',
              icono: '★',
              activo: true,
              alHacerClic: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
            },
          ],
        },
      ]}
      leyenda="Panel del aliado"
      titulo="Reseñas recibidas"
    >
      <ResenasRecibidas />
    </PanelShell>
  );
}
