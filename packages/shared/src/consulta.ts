import { z } from 'zod';
import { ESTADOS_CONSULTA, type EstadoConsulta, type TipoAliado } from './enums';

export const CONSULTAS_POR_PAGINA = 20;
export const MAX_CONSULTAS_POR_PAGINA = 100;

/** HU-014: parámetros de la URL de la lista de consultas del veterinario. */
export const listarConsultasSchema = z.object({
  estado: z.enum(ESTADOS_CONSULTA, { error: 'El estado debe ser ABIERTA o CERRADA' }).optional(),
  pagina: z.coerce
    .number({ error: 'La página debe ser un número' })
    .int('La página debe ser un número entero')
    .min(1, 'La página empieza en 1')
    .default(1),
  limite: z.coerce
    .number({ error: 'El límite debe ser un número' })
    .int('El límite debe ser un número entero')
    .min(1, 'El límite mínimo es 1')
    .max(MAX_CONSULTAS_POR_PAGINA, `El límite máximo es ${MAX_CONSULTAS_POR_PAGINA}`)
    .default(CONSULTAS_POR_PAGINA),
});
export type ListarConsultas = z.infer<typeof listarConsultasSchema>;

/** Una consulta en la lista del veterinario. */
export type ConsultaResumen = {
  id: string;
  citaId: string;
  fecha: string;
  servicio: string;
  mascota: { id: string; nombre: string; especie: string };
  motivoConsulta: string;
  estado: EstadoConsulta;
  cerradaEn: string | null;
};

/** Detalle de una consulta propia: el resumen más la anamnesis. */
export type ConsultaDetalle = ConsultaResumen & {
  citaFin: string;
  cerradaPor: string | null;
  cerradaPorNombre: string | null;
  descripcionPropietario: string | null;
  estadoMental: string | null;
  condicionCorporal: string | null;
  comportamiento: string | null;
  estadoGeneral: string | null;
  signosClinicos: SignosClinicos | null;
  planClinico: PlanClinico | null;
  creadaEn: string;
};

export type PlanClinico = {
  id: string;
  listaProblemas: string;
  diagnosticoPresuntivo: string;
  tratamiento: string | null;
  examenes: string | null;
  observaciones: string | null;
  creadoEn: string;
  actualizadoEn: string;
};

export type SignosClinicos = {
  id: string;
  pesoKg: number | null;
  temperaturaC: number | null;
  frecuenciaCardiaca: number | null;
  frecuenciaRespiratoria: number | null;
  pulso: string | null;
  mucosas: string | null;
  llenadoCapilarSeg: number | null;
  glucemiaMgDl: number | null;
  presionArterial: string | null;
  creadoEn: string;
};

export type FotoConsulta = {
  id: string;
  url: string;
};

export type ControlSeguimiento = {
  id: string;
  consultaId: string;
  mascotaId: string;
  fechaControl: string;
  fin: string;
  creadoEn: string;
  actualizadoEn: string;
};

export type AnotacionConsulta = {
  id: string;
  consultaId: string;
  campo: string;
  texto: string;
  autorId: string;
  autorNombre: string;
  creadoEn: string;
};

const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional();
const decimalOpcional = (max: number) =>
  z
    .number()
    .finite()
    .min(0)
    .max(max)
    // `valor * 100` arrastra error de coma flotante (38.7 * 100 = 3870.0000000000005), así que se
    // compara contra el entero más cercano con una tolerancia en vez de exigir un entero exacto.
    .refine(
      (valor) => Math.abs(valor * 100 - Math.round(valor * 100)) < 1e-6,
      'Usa máximo dos decimales',
    )
    .nullable()
    .optional();

/** Datos propios de la consulta, capturados al crearla. */
const datosConsultaSchema = z
  .object({
    motivoConsulta: z.string().trim().min(1, 'El motivo de consulta es obligatorio').max(500),
    descripcionPropietario: textoOpcional(2_000),
    estadoMental: textoOpcional(300),
    condicionCorporal: textoOpcional(300),
    comportamiento: textoOpcional(500),
    estadoGeneral: textoOpcional(500),
  })
  .strict();

/** HU-038: datos de signos clínicos; consultaId se toma de la ruta. */
export const registrarAnamnesisSchema = z
  .object({
    pesoKg: decimalOpcional(9_999.99),
    temperaturaC: decimalOpcional(99.99),
    frecuenciaCardiaca: z.number().int().min(0).max(32_767).nullable().optional(),
    frecuenciaRespiratoria: z.number().int().min(0).max(32_767).nullable().optional(),
    pulso: textoOpcional(120),
    mucosas: textoOpcional(300),
    llenadoCapilarSeg: decimalOpcional(99.99),
    glucemiaMgDl: decimalOpcional(9_999.99),
    presionArterial: textoOpcional(120),
  })
  .strict();
export type RegistrarAnamnesis = z.infer<typeof registrarAnamnesisSchema>;

/** HU-039: el problema y el diagnóstico son requeridos; las demás secciones pueden quedar vacías. */
export const registrarPlanClinicoSchema = z
  .object({
    listaProblemas: z.string().trim().min(1, 'La lista de problemas es obligatoria').max(4_000),
    diagnosticoPresuntivo: z
      .string()
      .trim()
      .min(1, 'El diagnóstico presuntivo es obligatorio')
      .max(4_000),
    tratamiento: textoOpcional(4_000),
    examenes: textoOpcional(4_000),
    observaciones: textoOpcional(4_000),
  })
  .strict();
export type RegistrarPlanClinico = z.infer<typeof registrarPlanClinicoSchema>;

/** HU-040: fotos referenciadas por URL; la API no recibe archivos binarios ni otros anexos. */
export const agregarFotoConsultaSchema = z
  .object({
    url: z
      .url('La URL de la foto no es válida')
      .max(2_048, 'La URL de la foto es demasiado larga')
      .refine((valor) => {
        try {
          const url = new URL(valor);
          return url.protocol === 'https:' && !url.username && !url.password;
        } catch {
          return false;
        }
      }, 'La foto debe usar una URL HTTPS válida'),
  })
  .strict();
export type AgregarFotoConsulta = z.infer<typeof agregarFotoConsultaSchema>;

/** HU-041: fecha y hora futura del control, con zona explícita; el control dura una hora. */
export const programarControlSchema = z
  .object({
    fechaControl: z.iso.datetime({
      offset: true,
      error: 'Usa fecha y hora con zona horaria, por ejemplo 2026-12-24T08:00:00-05:00',
    }),
  })
  .strict();
export type ProgramarControl = z.infer<typeof programarControlSchema>;

/** HU-042: una corrección nueva debe indicar el campo original y su aclaración. */
export const crearAnotacionConsultaSchema = z
  .object({
    campo: z.string().trim().min(1, 'Indica el campo que estás corrigiendo').max(120),
    texto: z.string().trim().min(1, 'El texto de la corrección es obligatorio').max(4_000),
  })
  .strict();
export type CrearAnotacionConsulta = z.infer<typeof crearAnotacionConsultaSchema>;

export const crearConsultaSchema = datosConsultaSchema.extend({
  citaId: z.uuid('La cita debe ser un UUID válido'),
});
export type CrearConsulta = z.infer<typeof crearConsultaSchema>;

export type PaginaConsultas = {
  items: ConsultaResumen[];
  total: number;
  pagina: number;
  limite: number;
};

/** HU-014: perfil del veterinario autenticado. */
export type PerfilVeterinario = {
  id: string;
  usuario: { id: string; nombre: string; correo: string; celular: string };
  aliado: { id: string; nombre: string; tipo: TipoAliado };
  fotoUrl: string | null;
  descripcion: string | null;
};
