import type { EncabezadoHistoriaClinica, EstadoConsulta } from '@veto/shared';
import { textoEdad } from './adopcion';

/** Texto y color del estado del registro clínico (HU-017), igual en todas las pantallas. */
export const ESTADO_REGISTRO: Record<
  EstadoConsulta,
  { texto: string; tono: 'success' | 'warning' | 'info' }
> = {
  ABIERTA: { texto: 'En elaboración', tono: 'warning' },
  CERRADA: { texto: 'Cerrado', tono: 'success' },
};

/** Edad de la mascota: desde la fecha de nacimiento o, si no hay, los meses guardados. */
export function edadDeMascota(mascota: EncabezadoHistoriaClinica['mascota']): string | null {
  if (mascota.fechaNacimiento) {
    const nacimiento = new Date(`${mascota.fechaNacimiento}T00:00:00`);
    const hoy = new Date();
    let meses =
      (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + hoy.getMonth() - nacimiento.getMonth();
    if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
    return meses < 1 ? 'Menos de 1 mes' : textoEdad(meses);
  }
  if (mascota.edadMeses === null) return null;
  return mascota.edadMeses < 1 ? 'Menos de 1 mes' : textoEdad(mascota.edadMeses);
}
