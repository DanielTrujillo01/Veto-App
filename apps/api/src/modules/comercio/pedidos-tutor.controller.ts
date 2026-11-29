import { Controller, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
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

  @Patch(':pedidoId/cancelacion')
  @ApiOperation({
    summary: 'Cancelar un pedido propio antes del despacho (HU-049)',
    description:
      'Solo permite cancelar pedidos PENDIENTE o CONFIRMADO. La base de datos registra el historial y repone el inventario en la misma transacción.',
  })
  @ApiResponse({ status: 200, description: 'El pedido quedó CANCELADO.' })
  @ApiResponse({ status: 400, description: 'El identificador del pedido no es un UUID válido.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 403, description: 'La cuenta no tiene el rol Tutor.' })
  @ApiResponse({ status: 404, description: 'El pedido no existe o no pertenece al tutor.' })
  @ApiResponse({
    status: 409,
    description: 'El pedido no es cancelable; la respuesta incluye estado actual y causa.',
  })
  @ApiResponse({ status: 500, description: 'Error interno al cancelar el pedido.' })
  cancelar(
    @Req() request: RequestAutenticada,
    @Param('pedidoId', new ParseUUIDPipe()) pedidoId: string,
  ) {
    return this.pedidos.cancelarParaTutor(request.usuario.id, pedidoId);
  }
}
