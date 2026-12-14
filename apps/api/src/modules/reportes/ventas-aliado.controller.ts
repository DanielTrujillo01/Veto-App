import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  InternalServerErrorException,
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
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { AliadosService } from '../aliados/aliados.service';
import { fechaSoportada } from './fecha-soportada';
import {
  resolverComparacion,
  VentasAliadoService,
  type PeriodoVentas,
} from './ventas-aliado.service';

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

function resolverPeriodo(filtros: z.output<typeof filtrosSchema>): PeriodoVentas {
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
    const desde = `${String(filtros.anio).padStart(4, '0')}-${String(filtros.mes).padStart(2, '0')}-01`;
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
      desde,
      hasta: `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${ultimoDia}`,
    };
  }
  return { tipo, desde: filtros.desde!, hasta: filtros.hasta! };
}

// Las consultas solo admiten fechas de los años 0001 a 9999. Un extremo del período o de su
// comparación fuera de ese calendario es un filtro inválido, no un fallo del servidor.
function validarCalendario(periodo: PeriodoVentas): void {
  if (!periodo.desde || !periodo.hasta) return;
  if (
    !fechaSoportada(periodo.desde) ||
    !fechaSoportada(periodo.hasta) ||
    !fechaSoportada(resolverComparacion(periodo)!.desde)
  ) {
    throw new BadRequestException(
      'El período o su comparación quedan fuera del calendario admitido (años 0001 a 9999)',
    );
  }
}

@ApiTags('reportes')
@Controller('aliados/me/reportes/ventas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ALIADO')
export class VentasAliadoController {
  constructor(
    private readonly aliados: AliadosService,
    private readonly ventas: VentasAliadoService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar el dashboard de ventas del aliado autenticado (HU-072)',
    description:
      'Resuelve el aliado desde la sesión. Los productos se cuentan al entregarse; la demanda de servicios ' +
      'usa citas AGENDADA, FINALIZADA y NO_ASISTIO; el valor bruto de servicios usa citas FINALIZADA. ' +
      'Incluye una serie temporal con granularidad automática y comparación contra el período equivalente anterior ' +
      'para períodos acotados. Las fechas se interpretan con el calendario America/Bogota y los importes no representan pagos recibidos.',
  })
  @ApiQuery({
    name: 'periodo',
    required: false,
    enum: ['HISTORICO', 'DIA', 'SEMANA', 'MES', 'RANGO'],
  })
  @ApiQuery({
    name: 'fecha',
    required: false,
    type: String,
    example: '2026-12-11',
    description: 'Obligatoria para DIA y SEMANA.',
  })
  @ApiQuery({
    name: 'anio',
    required: false,
    type: String,
    example: '2026',
    description: 'Obligatorio para MES.',
  })
  @ApiQuery({
    name: 'mes',
    required: false,
    type: String,
    example: '12',
    description: 'Obligatorio para MES, de 1 a 12.',
  })
  @ApiQuery({
    name: 'desde',
    required: false,
    type: String,
    example: '2026-12-01',
    description: 'Obligatoria para RANGO, fecha inclusiva.',
  })
  @ApiQuery({
    name: 'hasta',
    required: false,
    type: String,
    example: '2026-12-11',
    description: 'Obligatoria para RANGO, fecha inclusiva.',
  })
  @ApiOkResponse({
    description: 'Bloques y métricas correspondientes al tipo del aliado autenticado.',
    schema: {
      type: 'object',
      required: ['periodo', 'tipoAliado', 'serieTemporal'],
      properties: {
        periodo: {
          type: 'object',
          required: ['tipo', 'granularidad'],
          properties: {
            tipo: { type: 'string', enum: ['HISTORICO', 'DIA', 'SEMANA', 'MES', 'RANGO'] },
            granularidad: { type: 'string', enum: ['HORA', 'DIA', 'SEMANA', 'MES'] },
            desde: {
              type: 'string',
              format: 'date',
              description: 'Primer día incluido en America/Bogota.',
            },
            hasta: {
              type: 'string',
              format: 'date',
              description: 'Último día incluido en America/Bogota.',
            },
            zonaHoraria: {
              type: 'string',
              enum: ['America/Bogota'],
              description: 'Solo en períodos acotados.',
            },
            limites: {
              type: 'string',
              enum: ['inclusivos'],
              description: 'Solo en períodos acotados: desde y hasta se incluyen.',
            },
          },
        },
        tipoAliado: { type: 'string', enum: ['TIENDA', 'VET_INDEPENDIENTE', 'CLINICA'] },
        productos: {
          type: 'object',
          properties: {
            masVendidos: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  productoId: { type: 'string', format: 'uuid' },
                  nombre: { type: 'string' },
                  unidadesVendidas: { type: 'integer' },
                },
              },
            },
            unidadesVendidas: {
              type: 'integer',
              description: 'Unidades entregadas en el período, no limitado al top cinco.',
            },
            valorBrutoEntregado: {
              type: 'number',
              description:
                'Suma histórica de unidades por precio unitario; no son pagos recibidos.',
            },
          },
        },
        servicios: {
          type: 'object',
          properties: {
            masSolicitados: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  servicioId: { type: 'string', format: 'uuid' },
                  nombre: { type: 'string' },
                  solicitudes: { type: 'integer' },
                },
              },
            },
            solicitudes: {
              type: 'integer',
              description: 'Citas solicitadas incluidas en el período.',
            },
            valorBrutoFinalizado: {
              type: 'number',
              description:
                'Suma de precios guardados en citas finalizadas; no son pagos recibidos.',
            },
          },
        },
        valorBrutoCombinado: {
          type: 'number',
          description: 'Solo para CLINICA: suma de los valores brutos de productos y servicios.',
        },
        serieTemporal: {
          type: 'array',
          description:
            'Buckets horarios, diarios, semanales o mensuales con cero explícito en períodos vacíos.',
          items: {
            type: 'object',
            required: ['periodo'],
            properties: {
              periodo: { type: 'string', description: 'Etiqueta local America/Bogota.' },
              valorBrutoProductos: { type: 'number' },
              valorBrutoServicios: { type: 'number' },
              valorBrutoCombinado: { type: 'number', description: 'Solo para CLINICA.' },
            },
          },
        },
        comparacion: {
          type: 'object',
          description:
            'Solo en períodos acotados: totales de actividad e importe bruto del intervalo equivalente anterior. HISTORICO no tiene comparación.',
          properties: {
            periodo: {
              type: 'object',
              required: ['desde', 'hasta'],
              properties: {
                desde: { type: 'string', format: 'date' },
                hasta: { type: 'string', format: 'date' },
              },
            },
            productos: {
              type: 'object',
              properties: {
                unidadesVendidas: { type: 'integer' },
                valorBrutoEntregado: { type: 'number' },
              },
            },
            servicios: {
              type: 'object',
              properties: {
                solicitudes: { type: 'integer' },
                valorBrutoFinalizado: { type: 'number' },
              },
            },
            valorBrutoCombinado: { type: 'number', description: 'Solo para CLINICA.' },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Período, combinación de parámetros o fecha inválidos, incluidas las fechas cuyo período ' +
      'o comparación salen de los años 0001 a 9999.',
  })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({
    description: 'El usuario no tiene rol ALIADO o el tipo no participa en HU-072.',
  })
  @ApiNotFoundResponse({ description: 'La cuenta no tiene un aliado asociado.' })
  @ApiInternalServerErrorResponse({
    description: 'Fallo real de consulta; no se convierte en métricas vacías.',
  })
  async consultar(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtros = validar(filtrosSchema, query);
    const aliado = await this.aliados.obtenerDeUsuario(request.usuario.id);
    if (aliado.tipo === 'FUNDACION') {
      throw new ForbiddenException('El dashboard de ventas no está disponible para fundaciones');
    }
    if (
      aliado.tipo !== 'TIENDA' &&
      aliado.tipo !== 'VET_INDEPENDIENTE' &&
      aliado.tipo !== 'CLINICA'
    ) {
      throw new InternalServerErrorException('El tipo de aliado no está soportado');
    }
    const periodo = resolverPeriodo(filtros);
    validarCalendario(periodo);
    return this.ventas.consultar(aliado.id, aliado.tipo, periodo);
  }
}
