import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  CambiarEstadoPedido,
  CrearPedido,
  EstadoPedido,
  EstadoPedidoTutor,
  PedidoDetalle,
  PedidoListado,
  PedidoListadoTienda,
  TipoAliado,
} from '@veto/shared';
import { DatabaseService } from '../../database/database.service';
import { AliadosService } from '../aliados/aliados.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { CorreoService } from '../identidad/correo.service';
import { PedidosRepository, type PedidoConEstado } from './pedidos.repository';

const TIENDAS: TipoAliado[] = ['TIENDA'];

/** Transiciones ordinarias de tienda reflejadas por el trigger de pedido. */
const TRANSICIONES_TIENDA: Record<EstadoPedido, readonly EstadoPedido[]> = {
  PENDIENTE: ['CONFIRMADO'],
  CONFIRMADO: ['DESPACHADO'],
  DESPACHADO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

@Injectable()
export class PedidosService {
  private readonly logger = new Logger(PedidosService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repo: PedidosRepository,
    private readonly aliados: AliadosService,
    private readonly notificaciones: NotificacionesService,
    private readonly correo: CorreoService,
  ) {}

  async crearParaTutor(usuarioId: string, datos: CrearPedido): Promise<PedidoConEstado> {
    return this.db.withUser(usuarioId, async (client) => {
      try {
        return await this.repo.crearPedido(client, usuarioId, datos);
      } catch (error) {
        if (error instanceof Error && error.message === 'PRODUCTO_NO_DISPONIBLE') {
          throw new ConflictException('Uno o más productos ya no están disponibles');
        }
        if (error instanceof Error && error.message === 'STOCK_INSUFICIENTE') {
          throw new ConflictException('No hay stock suficiente para uno o más productos');
        }
        throw error;
      }
    });
  }

  async listarParaTienda(usuarioId: string, aliadoId: string): Promise<PedidoListadoTienda[]> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.aliados.verificarAdministrador(client, usuarioId, aliadoId, TIENDAS);
      return this.repo.listarDeTienda(client, aliadoId);
    });
  }

  async listarParaTutor(usuarioId: string): Promise<PedidoListado[]> {
    return this.db.withUser(usuarioId, (client) => this.repo.listarDelTutor(client, usuarioId));
  }

  async consultarParaTienda(
    usuarioId: string,
    aliadoId: string,
    pedidoId: string,
  ): Promise<PedidoDetalle> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.aliados.verificarAdministrador(client, usuarioId, aliadoId, TIENDAS);
      const pedido = await this.repo.detalleParaTienda(client, pedidoId, aliadoId);
      if (!pedido) {
        throw new NotFoundException('El pedido no existe o no pertenece a esta tienda');
      }
      return pedido;
    });
  }

  async cambiarEstado(
    usuarioId: string,
    aliadoId: string,
    pedidoId: string,
    datos: CambiarEstadoPedido,
  ): Promise<PedidoConEstado> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.aliados.verificarAdministrador(client, usuarioId, aliadoId, TIENDAS);

      const pedido = await this.repo.bloquearParaCambio(client, pedidoId, aliadoId);
      if (!pedido) {
        throw new NotFoundException('El pedido no existe o no pertenece a esta tienda');
      }

      // La cancelación corresponde al tutor en HU-049; no se expone como acción de la tienda.
      if (datos.estado === 'CANCELADO') {
        throw new ForbiddenException(
          'La tienda no puede cancelar pedidos; esa acción corresponde al tutor',
        );
      }

      // Repetir el mismo destino es idempotente y no genera una entrada adicional de historial.
      if (pedido.estado === datos.estado) {
        return { id: pedido.id, estado: pedido.estado };
      }

      if (!TRANSICIONES_TIENDA[pedido.estado].includes(datos.estado)) {
        throw new ConflictException({
          message: `No se puede cambiar el pedido de ${pedido.estado} a ${datos.estado}`,
          codigo: 'ESTADO_PEDIDO_INVALIDO',
          estadoActual: pedido.estado,
        });
      }

      const actualizado = await this.repo.cambiarEstado(client, pedidoId, aliadoId, datos.estado);
      if (!actualizado) {
        throw new NotFoundException('El pedido no existe o no pertenece a esta tienda');
      }
      await this.notificaciones.crearSinRomper(client, {
        usuarioId: pedido.tutor_id,
        tipo: 'PEDIDO_ESTADO',
        eventoEntidad: 'pedido',
        mensaje: `El estado de tu pedido cambió a ${actualizado.estado}.`,
        referenciaId: pedidoId,
      });
      return actualizado;
    });
  }

  async consultarParaTutor(usuarioId: string, pedidoId: string): Promise<EstadoPedidoTutor> {
    return this.db.withUser(usuarioId, async (client) => {
      const resultado = await this.repo.detalleParaTutor(client, pedidoId, usuarioId);
      if (!resultado) {
        throw new NotFoundException('El pedido no existe o no pertenece a tu cuenta');
      }
      return { ...resultado.pedido, historial: resultado.historial };
    });
  }

  async cancelarParaTutor(usuarioId: string, pedidoId: string): Promise<PedidoConEstado> {
    const resultado = await this.db.withUser(usuarioId, async (client) => {
      const pedido = await this.repo.bloquearParaCancelacion(client, pedidoId, usuarioId);
      if (!pedido) {
        throw new NotFoundException('El pedido no existe o no pertenece a tu cuenta');
      }

      if (!(['PENDIENTE', 'CONFIRMADO'] as EstadoPedido[]).includes(pedido.estado)) {
        throw this.errorPedidoNoCancelable(pedido.estado);
      }

      const cancelado = await this.repo.cancelarPedido(client, pedidoId, usuarioId);
      if (!cancelado) {
        throw new ConflictException({
          message: 'El pedido cambió y ya no se puede cancelar',
          codigo: 'PEDIDO_NO_CANCELABLE',
          estadoActual: pedido.estado,
          causa: 'El estado del pedido cambió durante la cancelación',
        });
      }

      await this.notificaciones.crearSinRomper(client, {
        usuarioId: pedido.tienda_usuario_id,
        tipo: 'PEDIDO_CANCELADO',
        eventoEntidad: 'pedido',
        mensaje: `El pedido ${pedido.id} fue cancelado por el tutor.`,
        referenciaId: pedido.id,
      });

      return {
        pedido: cancelado,
        destinatario: {
          correo: pedido.tienda_usuario_correo,
          nombre: pedido.tienda_usuario_nombre,
          tienda: pedido.tienda_nombre,
        },
      };
    });

    // El correo se envía después del commit: un fallo SMTP no revierte la cancelación ni el stock.
    try {
      await this.correo.enviarAvisoPedidoCancelado(
        resultado.destinatario.correo,
        resultado.destinatario.nombre,
        resultado.pedido.id,
        resultado.destinatario.tienda,
      );
    } catch (error) {
      const codigo =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : 'sin código';
      this.logger.error(`No se pudo enviar el aviso de cancelación del pedido (${codigo})`);
    }

    return resultado.pedido;
  }

  private errorPedidoNoCancelable(estado: EstadoPedido): ConflictException {
    const causa =
      estado === 'DESPACHADO'
        ? 'El pedido ya fue despachado'
        : estado === 'ENTREGADO'
          ? 'El pedido ya fue entregado'
          : 'El pedido ya está cancelado';
    return new ConflictException({
      message: `No se puede cancelar un pedido en estado ${estado}`,
      codigo: 'PEDIDO_NO_CANCELABLE',
      estadoActual: estado,
      causa,
    });
  }
}
