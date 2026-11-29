import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CambiarEstadoPedido,
  EstadoPedido,
  EstadoPedidoTutor,
  PedidoListadoTienda,
  TipoAliado,
} from '@veto/shared';
import { DatabaseService } from '../../database/database.service';
import { AliadosService } from '../aliados/aliados.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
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
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: PedidosRepository,
    private readonly aliados: AliadosService,
    private readonly notificaciones: NotificacionesService,
  ) {}

  async listarParaTienda(usuarioId: string, aliadoId: string): Promise<PedidoListadoTienda[]> {
    return this.db.withUser(usuarioId, async (client) => {
      await this.aliados.verificarAdministrador(client, usuarioId, aliadoId, TIENDAS);
      return this.repo.listarDeTienda(client, aliadoId);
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
}
