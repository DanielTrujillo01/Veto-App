/**
 * HU-052 · Notificaciones internas. La API (GET /notificaciones) todavía no guarda si se leyeron
 * (eso llega con HU-054), así que el navegador recuerda cuándo se abrió la bandeja por última vez
 * para resaltar las nuevas. No es un dato de seguridad: solo cambia cómo se ven.
 */

export type Notificacion = {
  id: string;
  tipo: string;
  mensaje: string;
  referenciaId: string | null;
  creadaEn: string;
};

export const CLAVE_ULTIMA_VISTA = 'veto:notificaciones:vistas-en';
export const EVENTO_NOTIFICACIONES = 'veto:notificaciones-vistas';

export function leerUltimaVista(): number {
  if (typeof window === 'undefined') return 0;
  return Number(window.localStorage.getItem(CLAVE_ULTIMA_VISTA) ?? 0) || 0;
}

export function marcarVistas(): void {
  window.localStorage.setItem(CLAVE_ULTIMA_VISTA, String(Date.now()));
  window.dispatchEvent(new Event(EVENTO_NOTIFICACIONES));
}

type Presentacion = {
  titulo: string;
  tono: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  icono: string;
  destino: (referenciaId: string, rol: string) => string | null;
};

const aCita = (id: string) => `/citas/${id}`;

const PRESENTACION: Record<string, Presentacion> = {
  CITA_ACEPTADA: { titulo: 'Cita aceptada', tono: 'success', icono: '✓', destino: aCita },
  CITA_RECHAZADA: { titulo: 'Cita rechazada', tono: 'error', icono: '!', destino: aCita },
  CITA_CANCELADA: { titulo: 'Cita cancelada', tono: 'neutral', icono: '×', destino: aCita },
  CITA_REPROGRAMADA: { titulo: 'Cita reprogramada', tono: 'info', icono: '↻', destino: aCita },
  CITA_RECORDATORIO: {
    titulo: 'Recordatorio de cita',
    tono: 'warning',
    icono: '◷',
    destino: aCita,
  },
  CITA_FINALIZADA: { titulo: 'Cita finalizada', tono: 'success', icono: '♡', destino: aCita },
  CITA_NO_ASISTIO: { titulo: 'Inasistencia registrada', tono: 'error', icono: '!', destino: aCita },
  PEDIDO_ESTADO: {
    titulo: 'Tu pedido cambió de estado',
    tono: 'info',
    icono: '⌂',
    destino: (id, rol) => (rol === 'TUTOR' ? `/pedidos/${id}` : null),
  },
  PEDIDO_CANCELADO: {
    titulo: 'Pedido cancelado por el tutor',
    tono: 'warning',
    icono: '⌂',
    destino: (_id, rol) => (rol === 'ALIADO' ? '/panel/aliado' : null),
  },
};

export function presentar(notificacion: Notificacion, rol: string) {
  const base = PRESENTACION[notificacion.tipo] ?? {
    titulo: 'Aviso de Veto',
    tono: 'info' as const,
    icono: 'i',
    destino: () => null,
  };
  return {
    ...base,
    href: notificacion.referenciaId ? base.destino(notificacion.referenciaId, rol) : null,
  };
}

const ESTADOS_LEGIBLES: Record<string, string> = {
  PENDIENTE: 'pendiente',
  CONFIRMADO: 'confirmado',
  DESPACHADO: 'despachado',
  ENTREGADO: 'entregado',
  CANCELADO: 'cancelado',
};

/** El mensaje lo arma la API: se muestran los estados en minúscula y sin puntos repetidos. */
export function mensajeLegible(mensaje: string) {
  return mensaje
    .replace(
      /\b(PENDIENTE|CONFIRMADO|DESPACHADO|ENTREGADO|CANCELADO)\b/g,
      (e) => ESTADOS_LEGIBLES[e],
    )
    .replace(/\.{2,}$/, '.');
}
