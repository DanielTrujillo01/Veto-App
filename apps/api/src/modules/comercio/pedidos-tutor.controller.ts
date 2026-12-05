import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { crearPedidoSchema } from '@veto/shared';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { PedidosService } from './pedidos.service';

@ApiTags('pedidos')
@Controller('pedidos')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class PedidosTutorController {
  constructor(private readonly pedidos: PedidosService) {}

  @Post()
  @ApiOperation({ summary: 'Crear un pedido desde el carrito (HU-047)' })
  @ApiResponse({
    status: 201,
    description: 'Pedido creado con precio y stock validados por el servidor.',
  })
  crear(@Req() request: RequestAutenticada, @Body() body: unknown) {
    return this.pedidos.crearParaTutor(request.usuario.id, validar(crearPedidoSchema, body));
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar los pedidos propios con sus productos (HU-050)',
    description:
      'Lista los pedidos del tutor con estado, fecha de creación y sus ítems con nombre actual del catálogo, precio histórico y cantidad. Sin pedidos devuelve [].',
  })
  @ApiResponse({ status: 200, description: 'Lista de pedidos propios, posiblemente vacía.' })
  @ApiResponse({ status: 401, description: 'Se requiere una sesión autenticada.' })
  @ApiResponse({ status: 403, description: 'La cuenta no tiene el rol Tutor.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar los pedidos.' })
  listar(@Req() request: RequestAutenticada) {
    return this.pedidos.listarParaTutor(request.usuario.id);
  }

  @Get(':pedidoId')
  @ApiOperation({
    summary: 'Consultar el detalle e historial de un pedido propio (HU-048-I/HU-050)',
    description:
      'Devuelve estado, total, fecha de creación, ítems con nombre actual del catálogo, precio histórico, cantidad e historial de estados en orden cronológico. ' +
      'Un pedido de otro tutor responde 404.',
  })
  @ApiResponse({ status: 200, description: 'Detalle e historial del pedido propio.' })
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
