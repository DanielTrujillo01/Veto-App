import { Controller, Get, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { PedidosService } from './pedidos.service';

@ApiTags('pedidos')
@Controller('pedidos')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class PedidosTutorController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get(':pedidoId')
  @ApiOperation({
    summary: 'Consultar el estado y el historial de un pedido propio (HU-048-I)',
    description:
      'Devuelve el estado actual y los cambios de estado en orden cronológico. ' +
      'Un pedido de otro tutor responde 404.',
  })
  @ApiResponse({ status: 200, description: 'Estado actual e historial del pedido.' })
  @ApiResponse({ status: 400, description: 'El identificador no es un UUID válido.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 403, description: 'La cuenta no tiene el rol Tutor.' })
  @ApiResponse({ status: 404, description: 'El pedido no existe o no pertenece al tutor.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar el pedido.' })
  consultar(
    @Req() request: RequestAutenticada,
    @Param('pedidoId', new ParseUUIDPipe()) pedidoId: string,
  ) {
    return this.pedidos.consultarParaTutor(request.usuario.id, pedidoId);
  }
}
