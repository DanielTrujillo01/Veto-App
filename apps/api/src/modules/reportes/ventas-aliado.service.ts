import { Injectable } from '@nestjs/common';
import type { TipoAliado } from '@veto/shared';
import { DatabaseService } from '../../database/database.service';

export type PeriodoVentas = {
  tipo: 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
  desde?: string;
  hasta?: string;
};

type ProductoMasVendido = {
  productoId: string;
  nombre: string;
  unidadesVendidas: number;
};

type ServicioMasSolicitado = {
  servicioId: string;
  nombre: string;
  solicitudes: number;
};

type ResultadoVentas = {
  productos_mas_vendidos: ProductoMasVendido[];
  valor_bruto_entregado: number | string;
  servicios_mas_solicitados: ServicioMasSolicitado[];
  valor_bruto_finalizado: number | string;
};

const CONSULTA_VENTAS = `
WITH parametros AS (
  SELECT $1::uuid AS aliado_id, $2::date AS desde, $3::date AS hasta, $4::text AS tipo_aliado
),
productos_entregados AS (
  SELECT ventas.producto_id, ventas.producto AS nombre, ventas.cantidad,
         ventas.precio_unitario, transicion.entregado_en
    FROM v_ventas_productos ventas
    JOIN parametros parametros ON parametros.aliado_id = ventas.aliado_id
    JOIN LATERAL (
      SELECT min(historial.cambiado_en) AS entregado_en
        FROM historial_estado historial
       WHERE historial.entidad = 'pedido'
         AND historial.entidad_id = ventas.pedido_id
         AND historial.estado_nuevo = 'ENTREGADO'
    ) transicion ON transicion.entregado_en IS NOT NULL
   WHERE parametros.tipo_aliado IN ('TIENDA', 'CLINICA')
     AND ventas.estado = 'ENTREGADO'
),
productos_periodo AS (
  SELECT productos_entregados.*
    FROM productos_entregados
    CROSS JOIN parametros
   WHERE parametros.desde IS NULL
      OR (productos_entregados.entregado_en >= (parametros.desde::timestamp AT TIME ZONE 'America/Bogota')
      AND productos_entregados.entregado_en < ((parametros.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota'))
),
productos_agrupados AS (
  SELECT producto_id, nombre, sum(cantidad)::integer AS unidades_vendidas
    FROM productos_periodo
   GROUP BY producto_id, nombre
),
productos_top AS (
  SELECT producto_id, nombre, unidades_vendidas
    FROM productos_agrupados
   ORDER BY unidades_vendidas DESC, nombre COLLATE "C", producto_id
   LIMIT 5
),
citas_solicitadas AS (
  SELECT cita.servicio_id, servicio.nombre, cita.inicio
    FROM cita
    JOIN servicio ON servicio.id = cita.servicio_id
    JOIN parametros ON parametros.aliado_id = cita.aliado_id
   WHERE parametros.tipo_aliado IN ('VET_INDEPENDIENTE', 'CLINICA')
     AND cita.estado IN ('AGENDADA', 'FINALIZADA', 'NO_ASISTIO')
     AND (parametros.desde IS NULL OR (
       cita.inicio >= (parametros.desde::timestamp AT TIME ZONE 'America/Bogota')
       AND cita.inicio < ((parametros.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota')
     ))
),
servicios_agrupados AS (
  SELECT servicio_id, nombre, count(*)::integer AS solicitudes
    FROM citas_solicitadas
   GROUP BY servicio_id, nombre
),
servicios_top AS (
  SELECT servicio_id, nombre, solicitudes
    FROM servicios_agrupados
   ORDER BY solicitudes DESC, nombre COLLATE "C", servicio_id
   LIMIT 5
),
citas_finalizadas AS (
  SELECT cita.precio, transicion.finalizada_en
    FROM cita
    JOIN parametros ON parametros.aliado_id = cita.aliado_id
    JOIN LATERAL (
      SELECT min(historial.cambiado_en) AS finalizada_en
        FROM historial_estado historial
       WHERE historial.entidad = 'cita'
         AND historial.entidad_id = cita.id
         AND historial.estado_nuevo = 'FINALIZADA'
    ) transicion ON transicion.finalizada_en IS NOT NULL
   WHERE parametros.tipo_aliado IN ('VET_INDEPENDIENTE', 'CLINICA')
     AND cita.estado = 'FINALIZADA'
),
citas_finalizadas_periodo AS (
  SELECT citas_finalizadas.precio
    FROM citas_finalizadas
    CROSS JOIN parametros
   WHERE parametros.desde IS NULL
      OR (citas_finalizadas.finalizada_en >= (parametros.desde::timestamp AT TIME ZONE 'America/Bogota')
      AND citas_finalizadas.finalizada_en < ((parametros.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota'))
)
SELECT COALESCE(
         (SELECT jsonb_agg(
                   jsonb_build_object(
                     'productoId', producto_id,
                     'nombre', nombre,
                     'unidadesVendidas', unidades_vendidas
                   ) ORDER BY unidades_vendidas DESC, nombre COLLATE "C", producto_id
                 )
            FROM productos_top),
         '[]'::jsonb
       ) AS productos_mas_vendidos,
       COALESCE((SELECT sum(cantidad * precio_unitario) FROM productos_periodo), 0)::numeric
         AS valor_bruto_entregado,
       COALESCE(
         (SELECT jsonb_agg(
                   jsonb_build_object(
                     'servicioId', servicio_id,
                     'nombre', nombre,
                     'solicitudes', solicitudes
                   ) ORDER BY solicitudes DESC, nombre COLLATE "C", servicio_id
                 )
            FROM servicios_top),
         '[]'::jsonb
       ) AS servicios_mas_solicitados,
       COALESCE((SELECT sum(precio) FROM citas_finalizadas_periodo), 0)::numeric
         AS valor_bruto_finalizado`;

@Injectable()
export class VentasAliadoService {
  constructor(private readonly db: DatabaseService) {}

  async consultar(aliadoId: string, tipoAliado: TipoAliado, periodo: PeriodoVentas) {
    const resultado = await this.db.query<ResultadoVentas>(CONSULTA_VENTAS, [
      aliadoId,
      periodo.desde ?? null,
      periodo.hasta ?? null,
      tipoAliado,
    ]);
    const fila = resultado.rows[0];
    if (!fila) throw new Error('La consulta de ventas no devolvió su fila de agregados');

    const respuesta: {
      periodo: PeriodoVentas & { zonaHoraria?: string; limites?: 'inclusivos' };
      tipoAliado: TipoAliado;
      productos?: { masVendidos: ProductoMasVendido[]; valorBrutoEntregado: number };
      servicios?: { masSolicitados: ServicioMasSolicitado[]; valorBrutoFinalizado: number };
      valorBrutoCombinado?: number;
    } = {
      periodo: {
        ...periodo,
        ...(periodo.desde && periodo.hasta
          ? { zonaHoraria: 'America/Bogota', limites: 'inclusivos' as const }
          : {}),
      },
      tipoAliado,
    };

    if (tipoAliado === 'TIENDA' || tipoAliado === 'CLINICA') {
      respuesta.productos = {
        masVendidos: fila.productos_mas_vendidos,
        valorBrutoEntregado: Number(fila.valor_bruto_entregado),
      };
    }
    if (tipoAliado === 'VET_INDEPENDIENTE' || tipoAliado === 'CLINICA') {
      respuesta.servicios = {
        masSolicitados: fila.servicios_mas_solicitados,
        valorBrutoFinalizado: Number(fila.valor_bruto_finalizado),
      };
    }
    if (tipoAliado === 'CLINICA') {
      respuesta.valorBrutoCombinado =
        respuesta.productos!.valorBrutoEntregado + respuesta.servicios!.valorBrutoFinalizado;
    }
    return respuesta;
  }
}
