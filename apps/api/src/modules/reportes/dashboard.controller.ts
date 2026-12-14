import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AuthGuard } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { DashboardService } from './dashboard.service';
import { DashboardPdfService } from './dashboard-pdf.service';

const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .refine((valor) => {
    const fecha = new Date(`${valor}T00:00:00.000Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
  }, 'La fecha no es válida');

const FiltrosDashboardSchema = z
  .object({
    desde: fechaSchema.optional(),
    hasta: fechaSchema.optional(),
    servicioId: z.string().uuid().optional(),
    aliadoId: z.string().uuid().optional(),
    especieId: z.coerce.number().int().min(1).max(32767).optional(),
    estado: z.enum(['PENDIENTE', 'AGENDADA', 'FINALIZADA', 'NO_ASISTIO', 'CANCELADA']).optional(),
  })
  .superRefine(({ desde, hasta }, contexto) => {
    if ((desde && !hasta) || (!desde && hasta)) {
      contexto.addIssue({
        code: 'custom',
        path: [desde ? 'hasta' : 'desde'],
        message: 'Envía ambas fechas o ninguna',
      });
    }
    if (desde && hasta && desde > hasta) {
      contexto.addIssue({
        code: 'custom',
        path: ['hasta'],
        message: 'La fecha hasta debe ser igual o posterior a desde',
      });
    }
  });

@ApiTags('reportes')
@Controller('admin/reportes')
@UseGuards(AuthGuard, RolesGuard)
@Roles('EQUIPO_VETO')
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly dashboardPdf: DashboardPdfService,
  ) {}

  @Get('dashboard')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Dashboard operativo en tiempo real (HU-070)',
    description:
      'Consulta datos actuales en cada petición. Si no se indican fechas usa los últimos 30 días ' +
      'calendario, inclusive, en America/Bogota. Cada métrica declara SIN_DATOS cuando el periodo ' +
      'no contiene registros fuente. Acepta filtros combinables por servicioId, aliadoId, especieId ' +
      'y estado; se aplican a todos los indicadores basados en citas. También entrega series para ' +
      'gráficos de barras por servicio, fecha, hora y estado dentro de la propiedad graficos.',
  })
  @ApiQuery({ name: 'desde', required: false, type: String, example: '2026-01-01' })
  @ApiQuery({ name: 'hasta', required: false, type: String, example: '2026-01-30' })
  @ApiQuery({ name: 'servicioId', required: false, type: String, format: 'uuid' })
  @ApiQuery({ name: 'aliadoId', required: false, type: String, format: 'uuid' })
  @ApiQuery({ name: 'especieId', required: false, type: Number, example: 1 })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: ['PENDIENTE', 'AGENDADA', 'FINALIZADA', 'NO_ASISTIO', 'CANCELADA'],
  })
  consultar(@Query() query: unknown) {
    const filtros = validar(FiltrosDashboardSchema, query);
    return this.dashboard.consultar(filtros);
  }

  @Get('dashboard/pdf')
  @ApiOperation({
    summary: 'Descargar el reporte del dashboard en PDF (HU-075)',
    description:
      'Genera el PDF con los indicadores y gráficos del dashboard aplicando los mismos filtros y permisos.',
  })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'Archivo PDF generado' })
  @ApiQuery({ name: 'desde', required: false, type: String, example: '2026-01-01' })
  @ApiQuery({ name: 'hasta', required: false, type: String, example: '2026-01-30' })
  @ApiQuery({ name: 'servicioId', required: false, type: String, format: 'uuid' })
  @ApiQuery({ name: 'aliadoId', required: false, type: String, format: 'uuid' })
  @ApiQuery({ name: 'especieId', required: false, type: Number, example: 1 })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: ['PENDIENTE', 'AGENDADA', 'FINALIZADA', 'NO_ASISTIO', 'CANCELADA'],
  })
  async descargarPdf(@Query() query: unknown, @Res() response: Response): Promise<void> {
    const filtros = validar(FiltrosDashboardSchema, query);
    const pdf = await this.dashboardPdf.generar(filtros);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', 'attachment; filename="reporte-dashboard.pdf"');
    response.send(pdf);
  }
}
