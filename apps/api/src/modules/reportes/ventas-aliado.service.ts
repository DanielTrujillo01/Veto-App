import { Injectable } from '@nestjs/common';
import type { TipoAliado } from '@veto/shared';
import { DatabaseService } from '../../database/database.service';

export type PeriodoVentas = {
  tipo: 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
  desde?: string;
  hasta?: string;
};

export type GranularidadVentas = 'HORA' | 'DIA' | 'SEMANA' | 'MES';

type RangoFechas = { desde: string; hasta: string };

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
  unidades_vendidas_totales: number | string;
  servicios_mas_solicitados: ServicioMasSolicitado[];
  valor_bruto_finalizado: number | string;
  solicitudes_totales: number | string;
  valor_bruto_entregado_anterior: number | string;
  unidades_vendidas_anterior: number | string;
  valor_bruto_finalizado_anterior: number | string;
  solicitudes_anterior: number | string;
};

type PuntoTemporalVentas = {
  periodo: string;
  valorBrutoProductos: number | string;
  valorBrutoServicios: number | string;
  valorBrutoCombinado: number | string;
};

type ResultadoSerieTemporal = {
  serie_temporal: PuntoTemporalVentas[];
};

function fechaUtc(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

function fechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function desplazarDias(fecha: Date, dias: number): Date {
  const resultado = new Date(fecha);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado;
}

export function resolverComparacion(periodo: PeriodoVentas): RangoFechas | undefined {
  if (!periodo.desde || !periodo.hasta) return undefined;

  if (periodo.tipo === 'MES') {
    const finMesAnterior = fechaUtc(periodo.desde);
    finMesAnterior.setUTCDate(0);
    const inicioMesAnterior = new Date(finMesAnterior);
    inicioMesAnterior.setUTCDate(1);
    return { desde: fechaIso(inicioMesAnterior), hasta: fechaIso(finMesAnterior) };
  }

  const dias =
    (fechaUtc(periodo.hasta).getTime() - fechaUtc(periodo.desde).getTime()) / 86400000 + 1;
  const hasta = desplazarDias(fechaUtc(periodo.desde), -1);
  const desde = desplazarDias(hasta, -(dias - 1));
  return { desde: fechaIso(desde), hasta: fechaIso(hasta) };
}

function resolverGranularidad(periodo: PeriodoVentas): GranularidadVentas {
  if (periodo.tipo === 'HISTORICO') return 'MES';
  if (periodo.tipo === 'DIA') return 'HORA';

  const dias =
    (fechaUtc(periodo.hasta!).getTime() - fechaUtc(periodo.desde!).getTime()) / 86400000 + 1;
  if (dias <= 31) return 'DIA';
  if (dias <= 180) return 'SEMANA';
  return 'MES';
}

// Los importes tienen dos decimales; sumarlos en coma flotante deja residuos como 30000.300000000003.
function sumarImportes(productos: number, servicios: number): number {
  return Math.round((productos + servicios) * 100) / 100;
}

const GRANULARIDAD_SQL: Record<GranularidadVentas, string> = {
  HORA: 'hour',
  DIA: 'day',
  SEMANA: 'week',
  MES: 'month',
};

// Los empates de los rankings usan la colación en español: con "C" las minúsculas y las
// tildes quedaban después de la Z y sacaban nombres del top cinco.
const CONSULTA_VENTAS = `
WITH parametros AS (
  SELECT $1::uuid AS aliado_id, $2::date AS desde, $3::date AS hasta, $4::text AS tipo_aliado,
         $5::date AS desde_anterior, $6::date AS hasta_anterior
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
productos_periodo_anterior AS (
  SELECT productos_entregados.*
    FROM productos_entregados
    CROSS JOIN parametros
   WHERE parametros.desde_anterior IS NOT NULL
     AND productos_entregados.entregado_en >=
         (parametros.desde_anterior::timestamp AT TIME ZONE 'America/Bogota')
     AND productos_entregados.entregado_en <
         ((parametros.hasta_anterior + 1)::timestamp AT TIME ZONE 'America/Bogota')
),
productos_agrupados AS (
  SELECT producto_id, nombre, sum(cantidad)::integer AS unidades_vendidas
    FROM productos_periodo
   GROUP BY producto_id, nombre
),
productos_top AS (
  SELECT producto_id, nombre, unidades_vendidas
    FROM productos_agrupados
   ORDER BY unidades_vendidas DESC, nombre COLLATE "es-x-icu", producto_id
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
citas_solicitadas_anterior AS (
  SELECT cita.id
    FROM cita
    JOIN parametros ON parametros.aliado_id = cita.aliado_id
   WHERE parametros.desde_anterior IS NOT NULL
     AND parametros.tipo_aliado IN ('VET_INDEPENDIENTE', 'CLINICA')
     AND cita.estado IN ('AGENDADA', 'FINALIZADA', 'NO_ASISTIO')
     AND cita.inicio >= (parametros.desde_anterior::timestamp AT TIME ZONE 'America/Bogota')
     AND cita.inicio < ((parametros.hasta_anterior + 1)::timestamp AT TIME ZONE 'America/Bogota')
),
servicios_agrupados AS (
  SELECT servicio_id, nombre, count(*)::integer AS solicitudes
    FROM citas_solicitadas
   GROUP BY servicio_id, nombre
),
servicios_top AS (
  SELECT servicio_id, nombre, solicitudes
    FROM servicios_agrupados
   ORDER BY solicitudes DESC, nombre COLLATE "es-x-icu", servicio_id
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
),
citas_finalizadas_periodo_anterior AS (
  SELECT citas_finalizadas.precio
    FROM citas_finalizadas
    CROSS JOIN parametros
   WHERE parametros.desde_anterior IS NOT NULL
     AND citas_finalizadas.finalizada_en >=
         (parametros.desde_anterior::timestamp AT TIME ZONE 'America/Bogota')
     AND citas_finalizadas.finalizada_en <
         ((parametros.hasta_anterior + 1)::timestamp AT TIME ZONE 'America/Bogota')
)
SELECT COALESCE(
         (SELECT jsonb_agg(
                   jsonb_build_object(
                     'productoId', producto_id,
                     'nombre', nombre,
                     'unidadesVendidas', unidades_vendidas
                   ) ORDER BY unidades_vendidas DESC, nombre COLLATE "es-x-icu", producto_id
                 )
            FROM productos_top),
         '[]'::jsonb
       ) AS productos_mas_vendidos,
       COALESCE((SELECT sum(cantidad * precio_unitario) FROM productos_periodo), 0)::numeric
         AS valor_bruto_entregado,
       COALESCE((SELECT sum(cantidad) FROM productos_periodo), 0)::integer
         AS unidades_vendidas_totales,
       COALESCE(
         (SELECT jsonb_agg(
                   jsonb_build_object(
                     'servicioId', servicio_id,
                     'nombre', nombre,
                     'solicitudes', solicitudes
                   ) ORDER BY solicitudes DESC, nombre COLLATE "es-x-icu", servicio_id
                 )
            FROM servicios_top),
         '[]'::jsonb
       ) AS servicios_mas_solicitados,
       COALESCE((SELECT sum(precio) FROM citas_finalizadas_periodo), 0)::numeric
         AS valor_bruto_finalizado,
       COALESCE((SELECT count(*) FROM citas_solicitadas), 0)::integer AS solicitudes_totales,
       COALESCE((SELECT sum(cantidad * precio_unitario) FROM productos_periodo_anterior), 0)::numeric
         AS valor_bruto_entregado_anterior,
       COALESCE((SELECT sum(cantidad) FROM productos_periodo_anterior), 0)::integer
         AS unidades_vendidas_anterior,
       COALESCE((SELECT sum(precio) FROM citas_finalizadas_periodo_anterior), 0)::numeric
         AS valor_bruto_finalizado_anterior,
       COALESCE((SELECT count(*) FROM citas_solicitadas_anterior), 0)::integer
         AS solicitudes_anterior`;

const CONSULTA_SERIE_TEMPORAL = `
WITH parametros AS (
  SELECT $1::uuid AS aliado_id, $2::date AS desde, $3::date AS hasta,
         $4::text AS tipo_aliado, $5::text AS granularidad
),
productos_entregados AS (
  SELECT ventas.cantidad, ventas.precio_unitario, transicion.entregado_en
    FROM v_ventas_productos ventas
    JOIN parametros ON parametros.aliado_id = ventas.aliado_id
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
actividad AS (
  SELECT entregado_en AS ocurrio_en FROM productos_entregados
  UNION ALL
  SELECT finalizada_en AS ocurrio_en FROM citas_finalizadas
),
limites AS (
  SELECT COALESCE(
           parametros.desde,
           (SELECT min((actividad.ocurrio_en AT TIME ZONE 'America/Bogota')::date) FROM actividad)
         ) AS desde,
         COALESCE(
           parametros.hasta,
           (SELECT max((actividad.ocurrio_en AT TIME ZONE 'America/Bogota')::date) FROM actividad)
         ) AS hasta
    FROM parametros
),
productos_periodo AS (
  SELECT productos_entregados.*
    FROM productos_entregados
    CROSS JOIN parametros
   WHERE parametros.desde IS NULL
      OR (productos_entregados.entregado_en >=
            (parametros.desde::timestamp AT TIME ZONE 'America/Bogota')
      AND productos_entregados.entregado_en <
            ((parametros.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota'))
),
citas_finalizadas_periodo AS (
  SELECT citas_finalizadas.*
    FROM citas_finalizadas
    CROSS JOIN parametros
   WHERE parametros.desde IS NULL
      OR (citas_finalizadas.finalizada_en >=
            (parametros.desde::timestamp AT TIME ZONE 'America/Bogota')
      AND citas_finalizadas.finalizada_en <
            ((parametros.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota'))
),
puntos AS (
  SELECT date_trunc(parametros.granularidad,
                    productos_periodo.entregado_en AT TIME ZONE 'America/Bogota') AS periodo,
         sum(productos_periodo.cantidad * productos_periodo.precio_unitario)::numeric
           AS valor_productos,
         0::numeric AS valor_servicios
    FROM productos_periodo
    CROSS JOIN parametros
   GROUP BY 1
  UNION ALL
  SELECT date_trunc(parametros.granularidad,
                    citas_finalizadas_periodo.finalizada_en AT TIME ZONE 'America/Bogota') AS periodo,
         0::numeric AS valor_productos,
         sum(citas_finalizadas_periodo.precio)::numeric AS valor_servicios
    FROM citas_finalizadas_periodo
    CROSS JOIN parametros
   GROUP BY 1
),
puntos_agrupados AS (
  SELECT periodo, sum(valor_productos)::numeric AS valor_productos,
         sum(valor_servicios)::numeric AS valor_servicios
    FROM puntos
   GROUP BY periodo
),
eje_temporal AS (
  SELECT generate_series(
           date_trunc(parametros.granularidad, limites.desde::timestamp),
           date_trunc(
             parametros.granularidad,
             CASE WHEN parametros.granularidad = 'hour'
               THEN limites.hasta::timestamp + interval '23 hours'
               ELSE limites.hasta::timestamp
             END
           ),
           CASE parametros.granularidad
             WHEN 'hour' THEN interval '1 hour'
             WHEN 'day' THEN interval '1 day'
             WHEN 'week' THEN interval '1 week'
             ELSE interval '1 month'
           END
         ) AS periodo
    FROM parametros
    CROSS JOIN limites
   WHERE limites.desde IS NOT NULL AND limites.hasta IS NOT NULL
     AND limites.hasta >= limites.desde
),
serie AS (
  SELECT eje_temporal.periodo,
         CASE parametros.granularidad
           WHEN 'hour' THEN to_char(eje_temporal.periodo, 'YYYY-MM-DD"T"HH24') || ':00'
           WHEN 'month' THEN to_char(eje_temporal.periodo, 'YYYY-MM')
           ELSE to_char(eje_temporal.periodo, 'YYYY-MM-DD')
         END AS etiqueta,
         COALESCE(puntos_agrupados.valor_productos, 0)::numeric AS valor_productos,
         COALESCE(puntos_agrupados.valor_servicios, 0)::numeric AS valor_servicios
    FROM eje_temporal
    CROSS JOIN parametros
    LEFT JOIN puntos_agrupados ON puntos_agrupados.periodo = eje_temporal.periodo
)
SELECT COALESCE(
         jsonb_agg(
           jsonb_build_object(
             'periodo', etiqueta,
             'valorBrutoProductos', valor_productos,
             'valorBrutoServicios', valor_servicios,
             'valorBrutoCombinado', valor_productos + valor_servicios
           ) ORDER BY periodo
         ),
         '[]'::jsonb
       ) AS serie_temporal
  FROM serie`;

@Injectable()
export class VentasAliadoService {
  constructor(private readonly db: DatabaseService) {}

  async consultar(aliadoId: string, tipoAliado: TipoAliado, periodo: PeriodoVentas) {
    const granularidad = resolverGranularidad(periodo);
    const periodoAnterior = resolverComparacion(periodo);
    const [resultado, resultadoSerie] = await Promise.all([
      this.db.query<ResultadoVentas>(CONSULTA_VENTAS, [
        aliadoId,
        periodo.desde ?? null,
        periodo.hasta ?? null,
        tipoAliado,
        periodoAnterior?.desde ?? null,
        periodoAnterior?.hasta ?? null,
      ]),
      this.db.query<ResultadoSerieTemporal>(CONSULTA_SERIE_TEMPORAL, [
        aliadoId,
        periodo.desde ?? null,
        periodo.hasta ?? null,
        tipoAliado,
        GRANULARIDAD_SQL[granularidad],
      ]),
    ]);
    const fila = resultado.rows[0];
    if (!fila) throw new Error('La consulta de ventas no devolvió su fila de agregados');
    const filaSerie = resultadoSerie.rows[0];
    if (!filaSerie) throw new Error('La consulta de ventas no devolvió su serie temporal');

    const respuesta: {
      periodo: PeriodoVentas & {
        granularidad: GranularidadVentas;
        zonaHoraria?: string;
        limites?: 'inclusivos';
      };
      tipoAliado: TipoAliado;
      serieTemporal: {
        periodo: string;
        valorBrutoProductos?: number;
        valorBrutoServicios?: number;
        valorBrutoCombinado?: number;
      }[];
      productos?: {
        masVendidos: ProductoMasVendido[];
        unidadesVendidas: number;
        valorBrutoEntregado: number;
      };
      servicios?: {
        masSolicitados: ServicioMasSolicitado[];
        solicitudes: number;
        valorBrutoFinalizado: number;
      };
      valorBrutoCombinado?: number;
      comparacion?: {
        periodo: RangoFechas;
        productos?: { unidadesVendidas: number; valorBrutoEntregado: number };
        servicios?: { solicitudes: number; valorBrutoFinalizado: number };
        valorBrutoCombinado?: number;
      };
    } = {
      periodo: {
        ...periodo,
        granularidad,
        ...(periodo.desde && periodo.hasta
          ? { zonaHoraria: 'America/Bogota', limites: 'inclusivos' as const }
          : {}),
      },
      tipoAliado,
      serieTemporal: filaSerie.serie_temporal.map((punto) => ({
        periodo: punto.periodo,
        ...(tipoAliado === 'TIENDA' || tipoAliado === 'CLINICA'
          ? { valorBrutoProductos: Number(punto.valorBrutoProductos) }
          : {}),
        ...(tipoAliado === 'VET_INDEPENDIENTE' || tipoAliado === 'CLINICA'
          ? { valorBrutoServicios: Number(punto.valorBrutoServicios) }
          : {}),
        ...(tipoAliado === 'CLINICA'
          ? { valorBrutoCombinado: Number(punto.valorBrutoCombinado) }
          : {}),
      })),
    };

    if (tipoAliado === 'TIENDA' || tipoAliado === 'CLINICA') {
      respuesta.productos = {
        masVendidos: fila.productos_mas_vendidos,
        unidadesVendidas: Number(fila.unidades_vendidas_totales),
        valorBrutoEntregado: Number(fila.valor_bruto_entregado),
      };
    }
    if (tipoAliado === 'VET_INDEPENDIENTE' || tipoAliado === 'CLINICA') {
      respuesta.servicios = {
        masSolicitados: fila.servicios_mas_solicitados,
        solicitudes: Number(fila.solicitudes_totales),
        valorBrutoFinalizado: Number(fila.valor_bruto_finalizado),
      };
    }
    if (tipoAliado === 'CLINICA') {
      respuesta.valorBrutoCombinado = sumarImportes(
        respuesta.productos!.valorBrutoEntregado,
        respuesta.servicios!.valorBrutoFinalizado,
      );
    }
    if (periodoAnterior) {
      respuesta.comparacion = {
        periodo: periodoAnterior,
        ...(tipoAliado === 'TIENDA' || tipoAliado === 'CLINICA'
          ? {
              productos: {
                unidadesVendidas: Number(fila.unidades_vendidas_anterior),
                valorBrutoEntregado: Number(fila.valor_bruto_entregado_anterior),
              },
            }
          : {}),
        ...(tipoAliado === 'VET_INDEPENDIENTE' || tipoAliado === 'CLINICA'
          ? {
              servicios: {
                solicitudes: Number(fila.solicitudes_anterior),
                valorBrutoFinalizado: Number(fila.valor_bruto_finalizado_anterior),
              },
            }
          : {}),
        ...(tipoAliado === 'CLINICA'
          ? {
              valorBrutoCombinado: sumarImportes(
                Number(fila.valor_bruto_entregado_anterior),
                Number(fila.valor_bruto_finalizado_anterior),
              ),
            }
          : {}),
      };
    }
    return respuesta;
  }
}
