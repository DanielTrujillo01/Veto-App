import { Body, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AuthGuard } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { IndicadoresPilotoService } from './indicadores-piloto.service';

const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .refine((valor) => {
    const fecha = new Date(`${valor}T00:00:00.000Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
  }, 'La fecha no es válida');

const FiltrosPeriodoSchema = z
  .object({ desde: fechaSchema, hasta: fechaSchema })
  .superRefine(({ desde, hasta }, contexto) => {
    if (desde > hasta) {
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
export class IndicadoresPilotoController {
  constructor(private readonly indicadores: IndicadoresPilotoService) {}

  @Get('indicadores-piloto')
  @ApiOperation({
    summary: 'Indicadores de éxito del piloto (HU-071)',
    description:
      'Recibe desde y hasta como parámetros de consulta (AAAA-MM-DD); por compatibilidad también los acepta en el cuerpo JSON; ambas fechas son inclusivas y se interpretan ' +
      'en America/Bogota. Aliados activos se filtran por fecha de creación y estado actual; las ' +
      'citas se filtran por inicio; tutores recurrentes tienen al menos dos citas finalizadas ' +
      'en el periodo. Satisfacción se declara no disponible mientras no exista una fuente activa ' +
      'de reseñas o encuestas.',
  })
  @ApiQuery({ name: 'desde', required: true, example: '2026-01-01' })
  @ApiQuery({ name: 'hasta', required: true, example: '2026-01-31' })
  consultar(@Query() query: Record<string, unknown>, @Body() body: unknown) {
    // Un navegador no puede enviar cuerpo en un GET: el front manda el periodo en la consulta.
    const cuerpo = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const periodo = validar(FiltrosPeriodoSchema, { ...cuerpo, ...query });
    return this.indicadores.consultar(periodo);
  }
}
