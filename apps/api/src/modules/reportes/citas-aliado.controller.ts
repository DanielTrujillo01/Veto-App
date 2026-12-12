import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AliadosService } from '../aliados/aliados.service';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { CitasAliadoService, type PeriodoCitas } from './citas-aliado.service';
import { fechaSoportada } from './fecha-soportada';

const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .refine((valor) => {
    const fecha = new Date(`${valor}T00:00:00.000Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
  }, 'La fecha no es válida');

const anioSchema = z
  .string()
  .regex(/^\d{4}$/, 'El año debe tener cuatro dígitos')
  .transform(Number);
const mesSchema = z
  .string()
  .regex(/^(0?[1-9]|1[0-2])$/, 'El mes debe estar entre 1 y 12')
  .transform(Number);

const filtrosSchema = z
  .object({
    periodo: z.enum(['HISTORICO', 'DIA', 'SEMANA', 'MES', 'RANGO']).optional(),
    fecha: fechaSchema.optional(),
    anio: anioSchema.optional(),
    mes: mesSchema.optional(),
    desde: fechaSchema.optional(),
    hasta: fechaSchema.optional(),
  })
  .strict()
  .superRefine((filtros, contexto) => {
    const periodo = filtros.periodo ?? 'HISTORICO';
    const permitidos: Record<string, string[]> = {
      HISTORICO: [],
      DIA: ['fecha'],
      SEMANA: ['fecha'],
      MES: ['anio', 'mes'],
      RANGO: ['desde', 'hasta'],
    };
    const campos = ['fecha', 'anio', 'mes', 'desde', 'hasta'] as const;
    for (const campo of campos) {
      if (filtros[campo] !== undefined && !permitidos[periodo].includes(campo)) {
        contexto.addIssue({
          code: 'custom',
          path: [campo],
          message: `El campo ${campo} no corresponde al período ${periodo}`,
        });
      }
    }
    const requeridos: Record<string, string[]> = {
      HISTORICO: [],
      DIA: ['fecha'],
      SEMANA: ['fecha'],
      MES: ['anio', 'mes'],
      RANGO: ['desde', 'hasta'],
    };
    for (const campo of requeridos[periodo]) {
      if (filtros[campo as keyof typeof filtros] === undefined) {
        contexto.addIssue({
          code: 'custom',
          path: [campo],
          message: `El campo ${campo} es obligatorio para el período ${periodo}`,
        });
      }
    }
    if (filtros.anio !== undefined && (filtros.anio < 1 || filtros.anio > 9999)) {
      contexto.addIssue({ code: 'custom', path: ['anio'], message: 'El año no es válido' });
    }
    if (
      filtros.periodo === 'RANGO' &&
      filtros.desde &&
      filtros.hasta &&
      filtros.desde > filtros.hasta
    ) {
      contexto.addIssue({
        code: 'custom',
        path: ['hasta'],
        message: 'La fecha hasta debe ser igual o posterior a desde',
      });
    }
  });

function fechaUtc(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

function fechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function desplazarDias(fecha: Date, dias: number): Date {
  const resultado = new Date(fecha);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado;
}

function resolverPeriodo(filtros: z.output<typeof filtrosSchema>): PeriodoCitas {
  const tipo = filtros.periodo ?? 'HISTORICO';
  if (tipo === 'HISTORICO') return { tipo };
  if (tipo === 'DIA') return { tipo, desde: filtros.fecha!, hasta: filtros.fecha! };
  if (tipo === 'SEMANA') {
    const referencia = fechaUtc(filtros.fecha!);
    const diasDesdeLunes = (referencia.getUTCDay() + 6) % 7;
    const desde = fechaIso(desplazarDias(referencia, -diasDesdeLunes));
    return { tipo, desde, hasta: fechaIso(desplazarDias(fechaUtc(desde), 6)) };
  }
  if (tipo === 'MES') {
    const anio = filtros.anio!;
    const mes = filtros.mes!;
    const ultimoDia =
      mes === 2
        ? anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0)
          ? 29
          : 28
        : [4, 6, 9, 11].includes(mes)
          ? 30
          : 31;
    return {
      tipo,
      desde: `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-01`,
      hasta: `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${ultimoDia}`,
    };
  }
  return { tipo, desde: filtros.desde!, hasta: filtros.hasta! };
}

function validarCalendario({ desde, hasta }: PeriodoCitas): void {
  if (!desde || !hasta) return;
  if (!fechaSoportada(desde) || !fechaSoportada(hasta)) {
    throw new BadRequestException(
      'El período queda fuera del calendario admitido (años 0001 a 9999)',
    );
  }
}

@ApiTags('reportes')
@Controller('aliados/me/reportes/citas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ALIADO')
export class CitasAliadoController {
  constructor(
    private readonly aliados: AliadosService,
    private readonly citas: CitasAliadoService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar el reporte de citas del aliado autenticado (HU-073)',
    description:
      'Devuelve el total de citas y el desglose por estado actual, filtrados por el aliado de la sesión. ' +
      'El total incluye AGENDADA, FINALIZADA, CANCELADA y NO_ASISTIO; citas PENDIENTE quedan fuera del reporte. ' +
      'Las fechas se atribuyen por cita.inicio en America/Bogota. No incluye ingresos ni datos de ventas.',
  })
  @ApiQuery({
    name: 'periodo',
    required: false,
    enum: ['HISTORICO', 'DIA', 'SEMANA', 'MES', 'RANGO'],
    description: 'Por defecto HISTORICO.',
  })
  @ApiQuery({
    name: 'fecha',
    required: false,
    type: String,
    example: '2026-12-11',
    description: 'Fecha requerida para DIA y SEMANA; en SEMANA se usa como referencia.',
  })
  @ApiQuery({
    name: 'anio',
    required: false,
    type: String,
    example: '2026',
    description: 'Año requerido junto con mes para el período MES.',
  })
  @ApiQuery({
    name: 'mes',
    required: false,
    type: String,
    example: '12',
    description: 'Mes calendario de 1 a 12; requerido para MES.',
  })
  @ApiQuery({
    name: 'desde',
    required: false,
    type: String,
    example: '2026-12-01',
    description: 'Fecha inicial inclusiva requerida para RANGO.',
  })
  @ApiQuery({
    name: 'hasta',
    required: false,
    type: String,
    example: '2026-12-11',
    description: 'Fecha final inclusiva requerida para RANGO.',
  })
  @ApiOkResponse({
    description: 'Total y conteos por los cuatro estados actuales de cita.',
    schema: {
      type: 'object',
      required: [
        'periodo',
        'totalCitas',
        'agendadas',
        'finalizadas',
        'canceladas',
        'inasistencias',
      ],
      properties: {
        periodo: {
          type: 'object',
          required: ['tipo'],
          properties: {
            tipo: { type: 'string', enum: ['HISTORICO', 'DIA', 'SEMANA', 'MES', 'RANGO'] },
            desde: { type: 'string', format: 'date' },
            hasta: { type: 'string', format: 'date' },
            zonaHoraria: { type: 'string', example: 'America/Bogota' },
            limites: { type: 'string', enum: ['inclusivos'] },
          },
        },
        totalCitas: { type: 'integer', minimum: 0 },
        agendadas: { type: 'integer', minimum: 0 },
        finalizadas: { type: 'integer', minimum: 0 },
        canceladas: { type: 'integer', minimum: 0 },
        inasistencias: { type: 'integer', minimum: 0 },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Período, combinación de parámetros o fecha inválidos, incluidas las fechas cuyo período ' +
      'sale de los años 0001 a 9999.',
  })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol ALIADO.' })
  @ApiNotFoundResponse({ description: 'La cuenta no tiene un aliado asociado.' })
  @ApiInternalServerErrorResponse({
    description: 'Fallo real de consulta; no se convierte en conteos cero.',
  })
  async consultar(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtros = validar(filtrosSchema, query);
    const aliado = await this.aliados.obtenerDeUsuario(request.usuario.id);
    const periodo = resolverPeriodo(filtros);
    validarCalendario(periodo);
    return this.citas.consultar(aliado.id, periodo);
  }
}
