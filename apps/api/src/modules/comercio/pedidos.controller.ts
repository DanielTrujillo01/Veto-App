import { Body, Controller, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { cambiarEstadoPedidoSchema } from '@veto/shared';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { PedidosService } from './pedidos.service';

@ApiTags('pedidos')
@Controller('aliados/:aliadoId/pedidos')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ALIADO')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Patch(':pedidoId/estado')
  @ApiOperation({
    summary: 'Cambiar el estado de un pedido de la tienda (HU-047)',
    description:
      'La tienda puede confirmar un pedido pendiente, despachar uno confirmado y marcar como entregado uno despachado. La cancelación corresponde al tutor (HU-049).',
  })
  @ApiResponse({ status: 200, description: 'Estado actualizado o ya vigente.' })
  @ApiResponse({ status: 400, description: 'UUID o estado con formato inválido.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({
    status: 403,
    description: 'La cuenta no puede administrar esta tienda o cancelar pedidos.',
  })
  @ApiResponse({ status: 404, description: 'Pedido inexistente o ajeno a la tienda.' })
  @ApiResponse({ status: 409, description: 'Transición no permitida para el estado actual.' })
  cambiarEstado(
    @Req() request: RequestAutenticada,
    @Param('aliadoId', new ParseUUIDPipe()) aliadoId: string,
    @Param('pedidoId', new ParseUUIDPipe()) pedidoId: string,
    @Body() body: unknown,
  ) {
    return this.pedidos.cambiarEstado(
      request.usuario.id,
      aliadoId,
      pedidoId,
      validar(cambiarEstadoPedidoSchema, body),
    );
  }
}
