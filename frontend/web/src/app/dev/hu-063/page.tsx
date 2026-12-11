'use client';

import { useRouter } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import { IconoHuella } from '@/components/ui/iconos';
import { ModeracionResenas } from './ModeracionResenas';

export default function Hu063DemoPage() {
  const router = useRouter();

  return (
    <PanelShell
      ficha={{ nombre: 'Equipo Veto', detalle: 'Administración', verificado: true }}
      grupos={[
        {
          nombre: 'Revisión',
          items: [
            {
              id: 'fundaciones',
              etiqueta: 'Fundaciones',
              icono: <IconoHuella tamano={18} />,
              activo: false,
              alHacerClic: () => router.push('/equipo-veto/fundaciones'),
            },
            {
              id: 'resenas',
              etiqueta: 'Reseñas',
              icono: '★',
              activo: true,
              alHacerClic: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
            },
          ],
        },
      ]}
      leyenda="Equipo Veto"
      titulo="Moderación de reseñas"
    >
      <ModeracionResenas />
    </PanelShell>
  );
}
