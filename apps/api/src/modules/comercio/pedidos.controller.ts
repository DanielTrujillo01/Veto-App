import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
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

  @Get()
  @ApiOperation({
    summary: 'Consultar los pedidos de la tienda administrada (HU-048-II)',
    description:
      'Lista todos los pedidos de la tienda con estado y líneas de producto, del más reciente al más antiguo. Sin pedidos devuelve [].',
  })
  @ApiResponse({ status: 200, description: 'Pedidos asociados exclusivamente a la tienda.' })
  @ApiResponse({ status: 400, description: 'El identificador de tienda no es un UUID válido.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 403, description: 'La cuenta no puede administrar esta tienda.' })
  @ApiResponse({ status: 404, description: 'La tienda no existe.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar los pedidos.' })
  listar(
    @Req() request: RequestAutenticada,
    @Param('aliadoId', new ParseUUIDPipe()) aliadoId: string,
  ) {
    return this.pedidos.listarParaTienda(request.usuario.id, aliadoId);
  }

  @Get(':pedidoId')
  @ApiOperation({
    summary: 'Consultar el detalle de un pedido de la tienda (HU-050)',
    description:
      'Devuelve el detalle de un pedido asociado a la tienda administrada, con estado, total e ítems. El nombre refleja el catálogo actual y el precio unitario es el guardado al comprar.',
  })
  @ApiResponse({ status: 200, description: 'Detalle de un pedido de la tienda.' })
  @ApiResponse({ status: 400, description: 'Algún identificador no es un UUID válido.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 403, description: 'La cuenta no puede administrar esta tienda.' })
  @ApiResponse({ status: 404, description: 'La tienda o el pedido no existe o no corresponde.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar el pedido.' })
  consultar(
    @Req() request: RequestAutenticada,
    @Param('aliadoId', new ParseUUIDPipe()) aliadoId: string,
    @Param('pedidoId', new ParseUUIDPipe()) pedidoId: string,
  ) {
    return this.pedidos.consultarParaTienda(request.usuario.id, aliadoId, pedidoId);
  }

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
