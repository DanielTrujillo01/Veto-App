import { Injectable } from '@nestjs/common';
import type { EstadoModeracion } from '@veto/shared';
import { DatabaseService, type Consultor } from '../../database/database.service';
import { ProductosGestionService } from '../comercio/productos-gestion.service';
import { ServiciosService } from '../servicios/servicios.service';
import { AdopcionService } from '../adopcion/adopcion.service';
import { ResenasService } from '../resenas/resenas.service';

type DatosModeracion = { estado: EstadoModeracion; motivo?: string };

@Injectable()
export class AdminModeracionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly servicios: ServiciosService,
    private readonly productos: ProductosGestionService,
    private readonly adopcion: AdopcionService,
    private readonly resenas: ResenasService,
  ) {}

  async listarResenas(adminId: string, estado?: EstadoModeracion) {
    const resenas = await this.database.withUser(adminId, (client) =>
      this.resenas.listarParaModeracion(client, estado),
    );
    return { resenas };
  }

  async moderarResena(adminId: string, id: string, datos: DatosModeracion) {
    const resena = await this.cambiarEstado(adminId, 'resena', id, datos, (client) =>
      this.resenas.cambiarModeracion(client, id, datos.estado),
    );
    return { resena };
  }

  async listarServicios(adminId: string, estado?: EstadoModeracion) {
    const servicios = await this.database.withUser(adminId, (client) =>
      this.servicios.listarParaModeracion(client, estado),
    );
    return { servicios };
  }

  async listarProductos(adminId: string, estado?: EstadoModeracion) {
    const productos = await this.database.withUser(adminId, (client) =>
      this.productos.listarParaModeracion(client, estado),
    );
    return { productos };
  }

  async listarFotos(adminId: string, estado?: EstadoModeracion) {
    const fotos = await this.database.withUser(adminId, (client) =>
      this.productos.listarFotosParaModeracion(client, estado),
    );
    return { fotos };
  }

  async listarMediosAdopcion(adminId: string, estado?: EstadoModeracion) {
    const medios = await this.database.withUser(adminId, (client) =>
      this.adopcion.listarMediosParaModeracion(client, estado),
    );
    return { medios };
  }

  async moderarServicio(adminId: string, id: string, datos: DatosModeracion) {
    const servicio = await this.cambiarEstado(adminId, 'servicio', id, datos, (client) =>
      this.servicios.cambiarModeracion(client, id, datos.estado),
    );
    return { servicio };
  }

  async moderarProducto(adminId: string, id: string, datos: DatosModeracion) {
    const producto = await this.cambiarEstado(adminId, 'producto', id, datos, (client) =>
      this.productos.cambiarModeracion(client, id, datos.estado),
    );
    return { producto };
  }

  async moderarFoto(adminId: string, id: string, datos: DatosModeracion) {
    const foto = await this.cambiarEstado(adminId, 'producto_foto', id, datos, (client) =>
      this.productos.cambiarModeracionFoto(client, id, datos.estado),
    );
    return { foto };
  }

  async moderarMedioAdopcion(adminId: string, id: string, datos: DatosModeracion) {
    const medio = await this.cambiarEstado(adminId, 'mascota_adopcion_media', id, datos, (client) =>
      this.adopcion.cambiarModeracionMedio(client, id, datos.estado),
    );
    return { medio };
  }

  private cambiarEstado<T>(
    adminId: string,
    objetivoTipo: 'servicio' | 'producto' | 'producto_foto' | 'mascota_adopcion_media' | 'resena',
    objetivoId: string,
    datos: DatosModeracion,
    actualizar: (client: Consultor) => Promise<T>,
  ): Promise<T> {
    return this.database.withUser(adminId, async (client) => {
      const resultado = await actualizar(client);
      const accion =
        datos.estado === 'PUBLICADO'
          ? 'PUBLICAR'
          : datos.estado === 'MARCADO'
            ? 'MARCAR'
            : 'OCULTAR';
      await client.query(
        `INSERT INTO accion_admin (admin_id, objetivo_tipo, objetivo_id, accion, motivo)
         VALUES ($1, $2, $3, $4, $5)`,
        [adminId, objetivoTipo, objetivoId, accion, datos.motivo ?? null],
      );
      return resultado;
    });
  }
}
