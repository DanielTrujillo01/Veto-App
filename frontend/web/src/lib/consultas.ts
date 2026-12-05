import type { ConsultaDetalle, EstadoConsulta, SignosClinicos } from '@veto/shared';
import { ZONA_HORARIA } from '@/lib/fechas';

/** HU-042 · Estado de la consulta: abierta (se edita) o cerrada (solo con anotaciones). */
export const ESTADO_CONSULTA: Record<
  EstadoConsulta,
  { texto: string; tono: 'success' | 'warning' | 'error' | 'info' | 'neutral' }
> = {
  ABIERTA: { texto: 'Abierta', tono: 'warning' },
  CERRADA: { texto: 'Cerrada', tono: 'success' },
};

/** HU-038 · Signos clínicos con su unidad, en el orden del formulario. */
export const SIGNOS: {
  campo: Exclude<keyof SignosClinicos, 'id' | 'creadoEn'>;
  etiqueta: string;
  unidad?: string;
  tipo: 'decimal' | 'entero' | 'texto';
  referencia?: boolean;
  pista?: string;
}[] = [
  { campo: 'pesoKg', etiqueta: 'Peso', unidad: 'kg', tipo: 'decimal' },
  { campo: 'temperaturaC', etiqueta: 'Temperatura', unidad: '°C', tipo: 'decimal' },
  { campo: 'frecuenciaCardiaca', etiqueta: 'Frecuencia cardiaca', unidad: 'lpm', tipo: 'entero' },
  {
    campo: 'frecuenciaRespiratoria',
    etiqueta: 'Frecuencia respiratoria',
    unidad: 'rpm',
    tipo: 'entero',
  },
  { campo: 'pulso', etiqueta: 'Pulso', tipo: 'texto', pista: 'Ej. fuerte, regular' },
  { campo: 'mucosas', etiqueta: 'Mucosas', tipo: 'texto', pista: 'Ej. rosadas, húmedas' },
  { campo: 'llenadoCapilarSeg', etiqueta: 'Llenado capilar', unidad: 's', tipo: 'decimal' },
  {
    campo: 'glucemiaMgDl',
    etiqueta: 'Glucemia',
    unidad: 'mg/dL',
    tipo: 'decimal',
    referencia: true,
  },
  {
    campo: 'presionArterial',
    etiqueta: 'Presión arterial',
    tipo: 'texto',
    referencia: true,
    pista: 'Ej. 120/80',
  },
];

/** Campos de la anamnesis (HU-037) para mostrarlos y para elegir qué corregir (HU-042). */
export const CAMPOS_CONSULTA: {
  campo: keyof Pick<
    ConsultaDetalle,
    | 'motivoConsulta'
    | 'descripcionPropietario'
    | 'estadoMental'
    | 'condicionCorporal'
    | 'comportamiento'
    | 'estadoGeneral'
  >;
  etiqueta: string;
}[] = [
  { campo: 'motivoConsulta', etiqueta: 'Motivo de consulta' },
  { campo: 'descripcionPropietario', etiqueta: 'Descripción del propietario' },
  { campo: 'estadoMental', etiqueta: 'Estado mental' },
  { campo: 'condicionCorporal', etiqueta: 'Condición corporal' },
  { campo: 'comportamiento', etiqueta: 'Comportamiento' },
  { campo: 'estadoGeneral', etiqueta: 'Estado general' },
];

export const CAMPOS_PLAN = [
  { campo: 'listaProblemas', etiqueta: 'Lista de problemas', obligatorio: true },
  { campo: 'diagnosticoPresuntivo', etiqueta: 'Diagnóstico presuntivo', obligatorio: true },
  { campo: 'tratamiento', etiqueta: 'Tratamiento', obligatorio: false },
  { campo: 'examenes', etiqueta: 'Exámenes', obligatorio: false },
  { campo: 'observaciones', etiqueta: 'Observaciones', obligatorio: false },
] as const;

/**
 * Convierte el valor de un `<input type="datetime-local">` (hora de Colombia) a ISO con zona
 * (-05:00), que es lo que pide HU-041. Colombia no tiene horario de verano.
 */
export function aIsoColombia(valorLocal: string): string {
  return `${valorLocal.length === 16 ? `${valorLocal}:00` : valorLocal}-05:00`;
}

/** Valor para `<input type="datetime-local">` a partir de un instante, en hora de Colombia. */
export function aValorLocal(instante: string): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instante));
  const p = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
