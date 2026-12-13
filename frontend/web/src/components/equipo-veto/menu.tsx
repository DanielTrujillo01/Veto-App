'use client';

/**
 * Menú lateral común del área del Equipo Veto (HU-063, 066, 067, 070, 071, 079). Todas las
 * pantallas de /equipo-veto usan el mismo `PanelShell` con estos grupos, para que la navegación
 * no cambie de una sección a otra.
 */

import type { ReactNode } from 'react';
import type { GrupoMenuPanel } from '@/components/panel/PanelShell';
import { IconoEstrella, IconoHuella } from '@/components/ui/iconos';
import { ApiError } from '@/lib/api';

export type SeccionEquipoVeto =
  'dashboard' | 'indicadores' | 'fundaciones' | 'contenido' | 'resenas' | 'cuentas';

function Trazo({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className="icono-linea"
      fill="none"
      height={18}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
      width={18}
    >
      {children}
    </svg>
  );
}

export const IconoGrafico = () => (
  <Trazo>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </Trazo>
);
const IconoMeta = () => (
  <Trazo>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
  </Trazo>
);
const IconoEscudo = () => (
  <Trazo>
    <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </Trazo>
);
const IconoPersonas = () => (
  <Trazo>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.5.8 2.6 2.6 3 5.2" />
  </Trazo>
);

const RUTAS: Record<SeccionEquipoVeto, string> = {
  dashboard: '/equipo-veto',
  indicadores: '/equipo-veto/indicadores',
  fundaciones: '/equipo-veto/fundaciones',
  contenido: '/equipo-veto/moderacion',
  resenas: '/equipo-veto/moderacion?tipo=resenas',
  cuentas: '/equipo-veto/cuentas',
};

export function gruposEquipoVeto(
  activa: SeccionEquipoVeto,
  ir: (ruta: string) => void,
): GrupoMenuPanel[] {
  const item = (id: SeccionEquipoVeto, etiqueta: string, icono: ReactNode) => ({
    id,
    etiqueta,
    icono,
    activo: id === activa,
    alHacerClic: () =>
      id === activa ? window.scrollTo({ top: 0, behavior: 'smooth' }) : ir(RUTAS[id]),
  });
  return [
    {
      nombre: 'Seguimiento',
      items: [
        item('dashboard', 'Dashboard', <IconoGrafico key="g" />),
        item('indicadores', 'Indicadores del piloto', <IconoMeta key="m" />),
      ],
    },
    {
      nombre: 'Revisión',
      items: [
        item('fundaciones', 'Fundaciones', <IconoHuella key="h" tamano={18} />),
        item('contenido', 'Contenido de aliados', <IconoEscudo key="e" />),
        item('resenas', 'Reseñas', <IconoEstrella key="r" tamano={18} />),
      ],
    },
    {
      nombre: 'Usuarios',
      items: [item('cuentas', 'Cuentas', <IconoPersonas key="p" />)],
    },
  ];
}

export const FICHA_EQUIPO_VETO = {
  nombre: 'Equipo Veto',
  detalle: 'Administración',
  verificado: true,
};

/** Mensaje claro para los errores de las rutas /admin (401/403 se explican al usuario). */
export function mensajeAdmin(causa: unknown, generico: string) {
  if (causa instanceof ApiError) {
    if (causa.status === 401) return 'Inicia sesión con una cuenta del Equipo Veto para continuar.';
    if (causa.status === 403) return 'Esta sección es solo para el Equipo Veto.';
    if (causa.status >= 500) return generico;
    return causa.message;
  }
  return generico;
}

export const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' })
    .format(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso))
    .replace(/\.\./g, '.');

export const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' })
    .format(new Date(iso))
    .replace(/\.\./g, '.');

/** Fecha local AAAA-MM-DD (America/Bogota en la práctica, la zona del navegador). */
export function hoyISO(desplazamientoDias = 0) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + desplazamientoDias);
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}
