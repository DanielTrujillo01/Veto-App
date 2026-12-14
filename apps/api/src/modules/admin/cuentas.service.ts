import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { EstadoAliado } from '@veto/shared';
import { DatabaseService } from '../../database/database.service';
import { AliadosService } from '../aliados/aliados.service';
import { IdentidadService } from '../identidad/identidad.service';

type EstadoCuentaAdmin = 'ACTIVA' | 'SUSPENDIDA' | 'ELIMINADA';
type EstadoOperativoCuenta = Exclude<EstadoCuentaAdmin, 'ELIMINADA'>;
type CambioEstadoCuenta = { estado: EstadoOperativoCuenta; motivo?: string };

@Injectable()
export class AdminCuentasService {
  constructor(
    private readonly database: DatabaseService,
    private readonly identidad: IdentidadService,
    private readonly aliados: AliadosService,
  ) {}

  async listar(adminId: string, estado?: EstadoCuentaAdmin) {
    const cuentas = await this.database.withUser(adminId, async (client) => {
      const resultado = await client.query(
        `SELECT u.id, u.nombre, u.celular, u.correo, u.rol, u.estado,
                u.creado_en AS "creadoEn", a.id AS "aliadoId",
                a.tipo AS "tipoAliado", a.nombre AS "nombreAliado",
                a.estado AS "estadoAliado"
           FROM usuario u
           LEFT JOIN aliado a ON a.usuario_id = u.id
          WHERE $1::estado_cuenta IS NULL OR u.estado = $1
          ORDER BY u.creado_en DESC, u.id`,
        [estado ?? null],
      );
      return resultado.rows;
    });
    return { cuentas };
  }

  async cambiarEstado(adminId: string, usuarioId: string, cambio: CambioEstadoCuenta) {
    if (adminId === usuarioId) {
      throw new ForbiddenException('No puedes cambiar el estado de tu propia cuenta');
    }

    return this.database.withUser(adminId, async (client) => {
      const resultadoCuenta = await client.query<{
        id: string;
        nombre: string;
        rol: string;
        estado: EstadoCuentaAdmin;
      }>(`SELECT id, nombre, rol, estado FROM usuario WHERE id = $1 FOR UPDATE`, [usuarioId]);
      const cuenta = resultadoCuenta.rows[0];
      if (!cuenta) throw new NotFoundException('La cuenta no existe');
      if (cuenta.estado === 'ELIMINADA') {
        throw new ConflictException('No se puede cambiar el estado de una cuenta eliminada');
      }
      if (cuenta.estado === cambio.estado) {
        throw new ConflictException('La cuenta ya tiene ese estado');
      }

      const resultadoAliado = await client.query<{
        id: string;
        tipo: string;
        nombre: string;
        estado: EstadoAliado;
      }>(`SELECT id, tipo, nombre, estado FROM aliado WHERE usuario_id = $1 FOR UPDATE`, [
        usuarioId,
      ]);
      const aliado = resultadoAliado.rows[0];

      const cuentaActualizada = await this.identidad.cambiarEstadoAdministrativo(
        client,
        usuarioId,
        cambio.estado,
      );
      await this.registrarAccion(client, adminId, 'usuario', usuarioId, cambio, cambio.estado);

      let estadoAliado = aliado?.estado ?? null;
      if (aliado && cambio.estado === 'SUSPENDIDA' && aliado.estado === 'ACTIVO') {
        const actualizado = await this.aliados.cambiarEstadoAdministrativo(
          client,
          aliado.id,
          'SUSPENDIDO',
        );
        estadoAliado = actualizado.estado;
        await this.registrarAccion(client, adminId, 'aliado', aliado.id, cambio, 'SUSPENDIDA');
      } else if (aliado && cambio.estado === 'ACTIVA' && aliado.estado === 'SUSPENDIDO') {
        const puedeReactivar = await this.aliadoSuspendidoPorEstaCuenta(
          client,
          usuarioId,
          aliado.id,
        );
        if (puedeReactivar) {
          const actualizado = await this.aliados.cambiarEstadoAdministrativo(
            client,
            aliado.id,
            'ACTIVO',
          );
          estadoAliado = actualizado.estado;
          await this.registrarAccion(client, adminId, 'aliado', aliado.id, cambio, 'ACTIVA');
        }
      }

      return {
        cuenta: { id: cuentaActualizada.id, estado: cuentaActualizada.estado },
        aliado: aliado ? { id: aliado.id, estado: estadoAliado } : null,
      };
    });
  }

  private async aliadoSuspendidoPorEstaCuenta(
    client: PoolClient,
    usuarioId: string,
    aliadoId: string,
  ): Promise<boolean> {
    const resultado = await client.query<{ puede_reactivar: boolean }>(
      `SELECT EXISTS (
         SELECT 1
           FROM accion_admin aa
          WHERE aa.objetivo_tipo = 'aliado' AND aa.objetivo_id = $2
            AND aa.accion = 'SUSPENDER'
            AND aa.id = (
              SELECT id FROM accion_admin
               WHERE objetivo_tipo = 'aliado' AND objetivo_id = $2
               ORDER BY creado_en DESC, id DESC LIMIT 1
            )
            AND aa.creado_en >= (
              SELECT max(creado_en) FROM accion_admin
               WHERE objetivo_tipo = 'usuario' AND objetivo_id = $1 AND accion = 'SUSPENDER'
            )
       ) AS puede_reactivar`,
      [usuarioId, aliadoId],
    );
    return resultado.rows[0]?.puede_reactivar ?? false;
  }

  private registrarAccion(
    client: PoolClient,
    adminId: string,
    objetivoTipo: 'usuario' | 'aliado',
    objetivoId: string,
    cambio: CambioEstadoCuenta,
    estado: EstadoOperativoCuenta,
  ) {
    const accion = estado === 'SUSPENDIDA' ? 'SUSPENDER' : 'REACTIVAR';
    return client.query(
      `INSERT INTO accion_admin (admin_id, objetivo_tipo, objetivo_id, accion, motivo)
       VALUES ($1, $2, $3, $4, $5)`,
      [adminId, objetivoTipo, objetivoId, accion, cambio.motivo ?? null],
    );
  }
}
