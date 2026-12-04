'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { IconoCampana } from '@/components/ui/iconos';
import { api } from '@/lib/api';
import { EVENTO_NOTIFICACIONES, leerUltimaVista, type Notificacion } from '@/lib/notificaciones';

/**
 * HU-052 · Campana del header con el número de notificaciones nuevas desde la última visita a
 * /notificaciones. Usa el mismo estilo del acceso al carrito (`public-cart`).
 */
export function NotificacionesEnlace({ onClick }: { onClick?: () => void }) {
  const [nuevas, setNuevas] = useState(0);

  const contar = useCallback(async () => {
    try {
      const { notificaciones } = await api<{ notificaciones: Notificacion[] }>('/notificaciones');
      const desde = leerUltimaVista();
      setNuevas(notificaciones.filter((n) => Date.parse(n.creadaEn) > desde).length);
    } catch {
      setNuevas(0);
    }
  }, []);

  useEffect(() => {
    void contar();
    const alVer = () => setNuevas(0);
    window.addEventListener(EVENTO_NOTIFICACIONES, alVer);
    return () => window.removeEventListener(EVENTO_NOTIFICACIONES, alVer);
  }, [contar]);

  return (
    <Link
      aria-label={
        nuevas ? `Notificaciones, ${nuevas} ${nuevas === 1 ? 'nueva' : 'nuevas'}` : 'Notificaciones'
      }
      className="public-cart"
      href="/notificaciones"
      onClick={onClick}
    >
      <IconoCampana tamano={24} />
      {nuevas > 0 && (
        <span aria-hidden="true" className="public-cart__count">
          {nuevas > 99 ? '99+' : nuevas}
        </span>
      )}
    </Link>
  );
}
