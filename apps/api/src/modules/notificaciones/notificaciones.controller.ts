import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { NotificacionesService } from './notificaciones.service';

@ApiTags('notificaciones')
@Controller('notificaciones')
@UseGuards(AuthGuard)
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar las notificaciones de la cuenta autenticada',
    description:
      'Devuelve todas las notificaciones propias, de la más reciente a la más antigua. No admite paginación ni modifica su estado de lectura.',
  })
  @ApiResponse({ status: 200, description: 'Notificaciones propias; puede ser una lista vacía.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar las notificaciones.' })
  listar(@Req() request: RequestAutenticada) {
    return this.notificaciones.listarPropias(request.usuario.id);
  }
}
