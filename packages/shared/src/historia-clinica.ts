import { z } from 'zod';
import type { EstadoCita, EstadoConsulta, SexoAnimal } from './enums';
import { textoLibreSchema } from './texto-libre';

// ---------------------------------------------------------------------------------------------
// HU-017 · Historia clínica de la mascota (incluye la anamnesis de HU-037)
//
// La historia clínica no es una tabla: es el encabezado (tutor y mascota) más las atenciones de la
// mascota, unidas por el id de cada cita. Cada atención puede tener un registro clínico (la
// consulta de esa cita): lo genera el veterinario o el administrador del aliado eligiendo al
// veterinario responsable. Abierto se edita; cerrado ya no cambia (las correcciones son de HU-042).
// ---------------------------------------------------------------------------------------------

/** Máximo de caracteres de cada campo del registro clínico (igual que la base, migración 0017). */
export const MAX_TEXTO_CLINICO = 2_000;

/** Campos de anamnesis con su etiqueta, en el orden en que se muestran. */
export const CAMPOS_ANAMNESIS = [
  { campo: 'motivoConsulta', etiqueta: 'Motivo de consulta' },
  { campo: 'descripcionPropietario', etiqueta: 'Lo que describe el tutor' },
  { campo: 'estadoMental', etiqueta: 'Estado mental' },
  { campo: 'condicionCorporal', etiqueta: 'Condición corporal' },
  { campo: 'comportamiento', etiqueta: 'Comportamiento' },
  { campo: 'estadoGeneral', etiqueta: 'Estado general' },
] as const;
export type CampoAnamnesis = (typeof CAMPOS_ANAMNESIS)[number]['campo'];

const textoClinico = (nombre: string) =>
  textoLibreSchema({
    maximo: MAX_TEXTO_CLINICO,
    noEsTexto: `${nombre} debe ser texto`,
    conControl: `${nombre} tiene caracteres no permitidos`,
    demasiadoLargo: (n) =>
      `${nombre} admite máximo ${MAX_TEXTO_CLINICO} caracteres (escribiste ${n})`,
  })
    .nullable()
    .optional()
    .transform((texto) => texto ?? null);

/**
 * HU-017: crear y editar el registro clínico de una cita usan este mismo esquema. Los campos
 * opcionales que no lleguen (o lleguen vacíos) quedan sin dato. `veterinarioId` es el
 * responsable: solo el administrador del aliado puede elegirlo; si no llega, el responsable es el
 * veterinario que hace la petición.
 */
export const guardarRegistroClinicoSchema = z.object({
  veterinarioId: z.uuid('Elige un veterinario válido').optional(),
  motivoConsulta: textoClinico('El motivo de consulta').refine((texto) => texto !== null, {
    message: 'El motivo de consulta es obligatorio',
  }),
  descripcionPropietario: textoClinico('Lo que describe el tutor'),
  estadoMental: textoClinico('El estado mental'),
  condicionCorporal: textoClinico('La condición corporal'),
  comportamiento: textoClinico('El comportamiento'),
  estadoGeneral: textoClinico('El estado general'),
});
export type GuardarRegistroClinico = z.infer<typeof guardarRegistroClinicoSchema>;

export type PersonaRef = { id: string; nombre: string };

/** El registro clínico (consulta) de una cita. */
export type RegistroClinico = {
  id: string;
  citaId: string;
  mascotaId: string;
  estado: EstadoConsulta;
  motivoConsulta: string;
  descripcionPropietario: string | null;
  estadoMental: string | null;
  condicionCorporal: string | null;
  comportamiento: string | null;
  estadoGeneral: string | null;
  /** Veterinario responsable (HU-017): se conserva al consultar y al cerrar. */
  responsable: PersonaRef;
  aliado: PersonaRef;
  cita: { inicio: string; fin: string; estado: EstadoCita; servicio: string };
  creadoEn: string;
  /** Usuario que lo generó (el veterinario o el administrador que eligió al responsable). */
  creadoPor: string | null;
  actualizadoEn: string | null;
  cerradaEn: string | null;
  cerradaPor: string | null;
};

/** Lo que necesita la pantalla de la cita para mostrar, crear o editar su registro clínico. */
export type RegistroClinicoDeCita = {
  registro: RegistroClinico | null;
  permisos: {
    /** Puede generarlo ahora (la cita ya empezó, está agendada o finalizada y no existe). */
    crear: boolean;
    /** Puede editarlo o cerrarlo (está abierto y es el responsable o el administrador). */
    editar: boolean;
    /** Es el administrador del aliado: elige o cambia al veterinario responsable. */
    elegirResponsable: boolean;
  };
  /** Por qué no se puede generar todavía (por ejemplo, la cita aún no empieza). */
  motivoNoCrear: string | null;
  /** Veterinarios activos del aliado, para elegir al responsable. */
  veterinarios: PersonaRef[];
  /** El veterinario de la cita, sugerido como responsable. */
  veterinarioSugeridoId: string | null;
};

/** Encabezado de la historia clínica: datos de la mascota y de su tutor. */
export type EncabezadoHistoriaClinica = {
  mascota: {
    id: string;
    nombre: string;
    especie: string;
    sexo: SexoAnimal;
    raza: string | null;
    fechaNacimiento: string | null;
    edadMeses: number | null;
    color: string | null;
    pesoKg: number | null;
    chip: string | null;
  };
  tutor: {
    id: string;
    nombre: string;
    tipoDocumento: string | null;
    numeroDocumento: string | null;
    celular: string;
    correo: string;
  };
};

/** Una atención (cita finalizada) de la historia clínica, con su registro clínico si lo tiene. */
export type AtencionClinica = {
  citaId: string;
  fecha: string;
  servicio: string;
  aliado: string;
  veterinario: string | null;
  recomendaciones: string | null;
  registro: RegistroClinico | null;
};

/** HU-017: historia clínica completa de una mascota, de la atención más reciente a la más antigua. */
export type HistoriaClinica = EncabezadoHistoriaClinica & { atenciones: AtencionClinica[] };

// ---------------------------------------------------------------------------------------------
// HU-011 · Historial de la mascota para su tutor
// ---------------------------------------------------------------------------------------------

/** Un evento del historial: una cita ya cerrada, con su estado real (HU-035). */
export type EventoHistorial = {
  citaId: string;
  fecha: string;
  estado: Extract<EstadoCita, 'FINALIZADA' | 'NO_ASISTIO' | 'CANCELADA'>;
  servicio: string;
  aliado: string;
  veterinario: string | null;
  /** Solo en citas finalizadas. */
  recomendaciones: string | null;
  /** El registro clínico, solo si ya está cerrado. */
  registro: RegistroClinico | null;
  /** La cita tiene un registro clínico que el veterinario todavía no cierra. */
  registroEnElaboracion: boolean;
};

/** HU-011: historial de una mascota del tutor, del evento más reciente al más antiguo. */
export type HistorialMascota = {
  mascota: { id: string; nombre: string; especie: string };
  eventos: EventoHistorial[];
};
