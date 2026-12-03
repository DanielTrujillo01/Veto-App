import { z } from 'zod';
import {
  ESTADOS_SOLICITUD,
  ESTADOS_MASCOTA_ADOPCION,
  SEXOS_ANIMAL,
  TAMANOS_MASCOTA,
  type EstadoSolicitud,
} from './enums';
import { urlImagenSchema } from './imagen';
import { celularSchema, numeroDocumentoSchema } from './usuario';

export const MAX_FOTOS_ADOPCION = 10;
export const MAX_VIDEO_ADOPCION = 1;

const urlVideoSchema = z
  .url({ protocol: /^https?$/, error: 'El video debe ser una URL http o https válida' })
  .max(2_048, 'La URL del video es demasiado larga');

const mediosAdopcionSchema = {
  fotos: z
    .array(urlImagenSchema)
    .max(MAX_FOTOS_ADOPCION, `Máximo ${MAX_FOTOS_ADOPCION} fotos`)
    .default([]),
  videoUrl: urlVideoSchema.optional(),
};

export const publicarMascotaAdopcionSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  especieId: z.number({ error: 'La especie es obligatoria' }).int().positive(),
  edadMeses: z.number().int().min(0, 'La edad no puede ser negativa'),
  sexo: z.enum(SEXOS_ANIMAL, { error: 'El sexo debe ser MACHO o HEMBRA' }),
  tamano: z.enum(TAMANOS_MASCOTA, {
    error: 'El tamaño debe ser PEQUENO, MEDIANO o GRANDE',
  }),
  ubicacion: z.string().trim().min(1, 'La ubicación es obligatoria').max(160),
  descripcion: z.string().trim().min(1).max(500).optional(),
  ...mediosAdopcionSchema,
});
export type PublicarMascotaAdopcion = z.infer<typeof publicarMascotaAdopcionSchema>;

export const editarMascotaAdopcionSchema = publicarMascotaAdopcionSchema;
export type EditarMascotaAdopcion = PublicarMascotaAdopcion;

export const cambiarEstadoMascotaAdopcionSchema = z.object({
  estado: z.enum(ESTADOS_MASCOTA_ADOPCION, { error: 'El estado no es válido' }),
});
export type CambiarEstadoMascotaAdopcion = z.infer<typeof cambiarEstadoMascotaAdopcionSchema>;

export const listarMascotasAdopcionSchema = z.object({
  estado: z.enum(ESTADOS_MASCOTA_ADOPCION, { error: 'El estado no es válido' }).optional(),
});
export type ListarMascotasAdopcion = z.infer<typeof listarMascotasAdopcionSchema>;

const enteroQueryAdopcionSchema = z
  .string()
  .regex(/^\d+$/, 'Debe ser un entero no negativo')
  .transform(Number)
  .pipe(z.number().int().min(0).max(32_767));

export const filtrarCatalogoAdopcionSchema = z
  .object({
    especieId: enteroQueryAdopcionSchema.pipe(z.number().min(1)).optional(),
    edadMinMeses: enteroQueryAdopcionSchema.optional(),
    edadMaxMeses: enteroQueryAdopcionSchema.optional(),
    tamano: z.enum(TAMANOS_MASCOTA, { error: 'El tamaño no es válido' }).optional(),
    ubicacion: z
      .string()
      .min(1, 'La ubicación no puede estar vacía')
      .max(160, 'La ubicación no puede superar 160 caracteres')
      .refine((valor) => valor.trim().length > 0, 'La ubicación no puede estar vacía')
      .optional(),
  })
  .refine(
    ({ edadMinMeses, edadMaxMeses }) =>
      edadMinMeses === undefined || edadMaxMeses === undefined || edadMinMeses <= edadMaxMeses,
    {
      message: 'La edad mínima no puede superar la edad máxima',
      path: ['edadMaxMeses'],
    },
  );
export type FiltrosCatalogoAdopcion = z.infer<typeof filtrarCatalogoAdopcionSchema>;

export type MascotaAdopcion = Omit<
  PublicarMascotaAdopcion,
  'descripcion' | 'fotos' | 'videoUrl'
> & {
  id: string;
  descripcion: string | null;
  fotos: string[];
  videoUrl: string | null;
  estado: (typeof ESTADOS_MASCOTA_ADOPCION)[number];
  creadoEn: string;
};

export type MascotaAdopcionPublica = Omit<MascotaAdopcion, 'estado' | 'creadoEn'> & {
  especie: string;
};

/** HU-090: etapas de respuestas del formulario que puede cambiar sin migrar su estructura. */
export const PASOS_SOLICITUD_ADOPCION = [
  'datos-personales',
  'hogar',
  'experiencia',
  'motivacion',
] as const;
export type PasoSolicitudAdopcion = (typeof PASOS_SOLICITUD_ADOPCION)[number];

export const datosPersonalesSolicitudSchema = z
  .object({
    nombreCompleto: z.string().trim().min(1).max(120).optional(),
    telefono: celularSchema.optional(),
    cedula: numeroDocumentoSchema.optional(),
    direccion: z.string().trim().min(1).max(250).optional(),
  })
  .strict();
export const datosPersonalesCompletosSchema = z
  .object({
    nombreCompleto: z.string().trim().min(1).max(120),
    telefono: celularSchema,
    cedula: numeroDocumentoSchema,
    direccion: z.string().trim().min(1).max(250),
  })
  .strict();
export type DatosPersonalesSolicitud = z.infer<typeof datosPersonalesCompletosSchema>;

export const hogarSolicitudSchema = z
  .object({
    tipoVivienda: z.string().trim().min(1, 'El tipo de vivienda es obligatorio').max(80),
    esPropia: z.boolean(),
    permiteMascotas: z.boolean(),
    tieneJardin: z.boolean(),
    personasEnCasa: z.number().int().min(1).max(100),
    alergicosEnCasa: z.boolean(),
  })
  .strict();
export type HogarSolicitud = z.infer<typeof hogarSolicitudSchema>;

export const experienciaSolicitudSchema = z
  .object({
    haTenidoMascotasAntes: z.boolean(),
    tieneMascotasActualmente: z.boolean(),
    descripcionMascotasActuales: z.string().trim().max(2_000).nullable().optional(),
    experienciaConAnimalesEspeciales: z.string().trim().max(2_000).nullable(),
  })
  .strict()
  .refine(
    (datos) =>
      !datos.tieneMascotasActualmente ||
      Boolean(datos.descripcionMascotasActuales && datos.descripcionMascotasActuales.length > 0),
    {
      message: 'Describe las mascotas que tienes actualmente',
      path: ['descripcionMascotasActuales'],
    },
  );
export type ExperienciaSolicitud = z.infer<typeof experienciaSolicitudSchema>;

export const guardarPasoSolicitudAdopcionSchema = z.discriminatedUnion('paso', [
  z
    .object({ paso: z.literal('datos-personales'), respuestas: datosPersonalesSolicitudSchema })
    .strict(),
  z.object({ paso: z.literal('hogar'), respuestas: hogarSolicitudSchema }).strict(),
  z.object({ paso: z.literal('experiencia'), respuestas: experienciaSolicitudSchema }).strict(),
  z
    .object({
      paso: z.literal('motivacion'),
      respuestas: z
        .object({
          motivacion: z
            .string()
            .trim()
            .min(10, 'Explica por qué quieres adoptar (mínimo 10 caracteres)')
            .max(2_000),
        })
        .strict(),
    })
    .strict(),
]);
export type GuardarPasoSolicitudAdopcion = z.infer<typeof guardarPasoSolicitudAdopcionSchema>;

export type BorradorSolicitudAdopcion = {
  mascotaAdopcionId: string;
  datosPersonales: DatosPersonalesSolicitud | null;
  hogar: HogarSolicitud | null;
  experiencia: ExperienciaSolicitud | null;
  motivacion: string | null;
  actualizadoEn: string;
  siguientePaso: PasoSolicitudAdopcion | 'enviar';
};

export type SolicitudAdopcionCreada = {
  id: string;
  mascotaAdopcionId: string;
  estado: string;
  creadoEn: string;
};

/** HU-091: estado vigente de una solicitud enviada por el tutor autenticado. */
export type SolicitudAdopcionTutor = {
  id: string;
  mascotaAdopcionId: string;
  mascotaNombre: string;
  estado: EstadoSolicitud;
  motivoDecision: string | null;
  creadoEn: string;
  estadoActualizadoEn: string;
};

/** HU-092: resultado de cancelar una solicitud propia. */
export type SolicitudAdopcionCancelada = {
  id: string;
  estado: 'CANCELADA';
  estadoActualizadoEn: string;
};

/** HU-093: solicitud recibida por una fundación para revisar el proceso de adopción. */
export type SolicitudAdopcionFundacion = {
  id: string;
  mascotaAdopcionId: string;
  mascotaNombre: string;
  estado: EstadoSolicitud;
  datosPersonales: DatosPersonalesSolicitud;
  hogar: HogarSolicitud;
  experiencia: ExperienciaSolicitud;
  motivacion: string;
  creadoEn: string;
  estadoActualizadoEn: string;
};

export const decisionSolicitudAdopcionSchema = z
  .object({
    estado: z.enum(ESTADOS_SOLICITUD).optional(),
    calificacion: z.number().int().min(1).max(5).optional(),
    motivo: z.string().trim().min(1).max(2_000).optional(),
  })
  .strict()
  .superRefine((decision, contexto) => {
    if (decision.estado === undefined && decision.calificacion === undefined) {
      contexto.addIssue({
        code: 'custom',
        message: 'Indica un estado o una calificación para guardar la revisión',
      });
    }
    if ((decision.estado === 'RECHAZADA' || decision.estado === 'CANCELADA') && !decision.motivo) {
      contexto.addIssue({
        code: 'custom',
        path: ['motivo'],
        message: 'El motivo es obligatorio para rechazar o cancelar la solicitud',
      });
    }
  });
export type DecisionSolicitudAdopcion = z.infer<typeof decisionSolicitudAdopcionSchema>;

/** HU-094: formulario recibido y datos de la última revisión de la fundación. */
export type SolicitudAdopcionDetalleFundacion = SolicitudAdopcionFundacion & {
  calificacion: number | null;
  motivoDecision: string | null;
  decididoPor: string | null;
  decididoEn: string | null;
};

/** HU-094: resultado de registrar una revisión o transición de estado. */
export type SolicitudAdopcionDecision = {
  id: string;
  estado: EstadoSolicitud;
  calificacion: number | null;
  motivoDecision: string | null;
  decididoPor: string;
  decididoEn: string;
};
