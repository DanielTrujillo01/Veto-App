import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

type FiltrosDashboard = {
  desde?: string;
  hasta?: string;
  servicioId?: string;
  aliadoId?: string;
  especieId?: number;
  estado?: 'PENDIENTE' | 'AGENDADA' | 'FINALIZADA' | 'NO_ASISTIO' | 'CANCELADA';
};

type ItemServicio = { id: string; nombre: string; solicitudes: number };
type ItemFecha = { fecha: string; solicitudes: number };
type ItemHora = { hora: number; solicitudes: number };
type ActividadRol = { rol: string; usuarios: number };
type Barra = { categoria: string; valor: number; referenciaId?: string };

type DashboardRow = {
  consultado_en: Date;
  desde: string;
  hasta: string;
  usuarios_con_sesion: string | number;
  actividad_por_rol: ActividadRol[];
  total_citas: string | number;
  citas_finalizadas: string | number;
  citas_no_asistio: string | number;
  citas_canceladas: string | number;
  citas_pendientes: string | number;
  citas_agendadas: string | number;
  base_rendimiento: string | number;
  tasa_finalizacion: string | number | null;
  tasa_inasistencia: string | number | null;
  tasa_cancelacion: string | number | null;
  servicios_mas_solicitados: ItemServicio[];
  fechas_mas_ocupadas: ItemFecha[];
  horas_mas_ocupadas: ItemHora[];
  servicios_grafico: { id: string; categoria: string; valor: number }[];
  fechas_grafico: Barra[];
  horas_grafico: { categoria: string; hora: number; valor: number }[];
  estados_grafico: Barra[];
};

@Injectable()
export class DashboardService {
  constructor(private readonly database: DatabaseService) {}

  async consultar(filtros: FiltrosDashboard) {
    const resultado = await this.database.query<DashboardRow>(
      `WITH parametros AS (
         SELECT COALESCE($1::date, (now() AT TIME ZONE 'America/Bogota')::date - 29) AS desde,
                COALESCE($2::date, (now() AT TIME ZONE 'America/Bogota')::date) AS hasta,
                $3::uuid AS servicio_id, $4::uuid AS aliado_id,
                $5::smallint AS especie_id, $6::estado_cita AS estado
       ), sesiones_actuales AS (
         SELECT s.usuario_id, u.rol
           FROM sesion s
           JOIN usuario u ON u.id = s.usuario_id
          WHERE s.expira_en > now() AND u.estado = 'ACTIVA' AND u.eliminado_en IS NULL
       ), actividad AS (
         SELECT count(DISTINCT usuario_id) AS usuarios_con_sesion
           FROM sesiones_actuales
       ), actividad_roles AS (
         SELECT rol, count(DISTINCT usuario_id) AS usuarios
           FROM sesiones_actuales
          GROUP BY rol
       ), citas_periodo AS (
         SELECT c.inicio, c.estado, s.id AS servicio_id, s.nombre AS servicio
           FROM cita c
           JOIN servicio s ON s.id = c.servicio_id
           JOIN aliado a ON a.id = c.aliado_id
           JOIN mascota m ON m.id = c.mascota_id
           CROSS JOIN parametros p
          WHERE c.inicio >= (p.desde::timestamp AT TIME ZONE 'America/Bogota')
            AND c.inicio < ((p.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota')
            AND (p.servicio_id IS NULL OR c.servicio_id = p.servicio_id)
            AND (p.aliado_id IS NULL OR c.aliado_id = p.aliado_id)
            AND (p.especie_id IS NULL OR m.especie_id = p.especie_id)
            AND (p.estado IS NULL OR c.estado = p.estado)
       ), totales AS (
         SELECT count(*) AS total_citas,
                count(*) FILTER (WHERE estado = 'FINALIZADA') AS citas_finalizadas,
                count(*) FILTER (WHERE estado = 'NO_ASISTIO') AS citas_no_asistio,
                count(*) FILTER (WHERE estado = 'CANCELADA') AS citas_canceladas,
                count(*) FILTER (WHERE estado = 'PENDIENTE') AS citas_pendientes,
                count(*) FILTER (WHERE estado = 'AGENDADA') AS citas_agendadas,
                count(*) FILTER (WHERE estado IN ('FINALIZADA', 'NO_ASISTIO', 'CANCELADA')) AS base_rendimiento
           FROM citas_periodo
       ), metricas AS (
         SELECT t.*,
                round(100.0 * citas_finalizadas / NULLIF(base_rendimiento, 0), 2) AS tasa_finalizacion,
                round(100.0 * citas_no_asistio / NULLIF(base_rendimiento, 0), 2) AS tasa_inasistencia,
                round(100.0 * citas_canceladas / NULLIF(base_rendimiento, 0), 2) AS tasa_cancelacion
           FROM totales t
       ), servicios AS (
         SELECT COALESCE(jsonb_agg(to_jsonb(top_servicios) ORDER BY solicitudes DESC, nombre), '[]'::jsonb) AS elementos
           FROM (
             SELECT servicio_id AS id, servicio AS nombre, count(*) AS solicitudes
               FROM citas_periodo
              GROUP BY servicio_id, servicio
              ORDER BY solicitudes DESC, nombre
              LIMIT 5
           ) top_servicios
       ), fechas AS (
         SELECT COALESCE(jsonb_agg(to_jsonb(top_fechas) ORDER BY solicitudes DESC, fecha), '[]'::jsonb) AS elementos
           FROM (
             SELECT to_char((inicio AT TIME ZONE 'America/Bogota')::date, 'YYYY-MM-DD') AS fecha,
                    count(*) AS solicitudes
               FROM citas_periodo
              GROUP BY (inicio AT TIME ZONE 'America/Bogota')::date
              ORDER BY solicitudes DESC, fecha
              LIMIT 5
           ) top_fechas
       ), horas AS (
         SELECT COALESCE(jsonb_agg(to_jsonb(top_horas) ORDER BY solicitudes DESC, hora), '[]'::jsonb) AS elementos
           FROM (
             SELECT extract(hour FROM inicio AT TIME ZONE 'America/Bogota')::int AS hora,
                    count(*) AS solicitudes
               FROM citas_periodo
              GROUP BY extract(hour FROM inicio AT TIME ZONE 'America/Bogota')::int
              ORDER BY solicitudes DESC, hora
              LIMIT 5
           ) top_horas
       ), servicios_grafico AS (
         SELECT COALESCE(
                  jsonb_agg(
                    jsonb_build_object('id', servicio_id, 'categoria', servicio, 'valor', solicitudes)
                    ORDER BY solicitudes DESC, servicio
                  ), '[]'::jsonb
                ) AS datos
           FROM (
             SELECT servicio_id, servicio, count(*) AS solicitudes
               FROM citas_periodo
              GROUP BY servicio_id, servicio
              ORDER BY solicitudes DESC, servicio
              LIMIT 10
           ) top_servicios
       ), fechas_grafico AS (
         SELECT COALESCE(
                  jsonb_agg(jsonb_build_object('categoria', fecha, 'valor', solicitudes) ORDER BY fecha),
                  '[]'::jsonb
                ) AS datos
           FROM (
             SELECT to_char((inicio AT TIME ZONE 'America/Bogota')::date, 'YYYY-MM-DD') AS fecha,
                    count(*) AS solicitudes
               FROM citas_periodo
              GROUP BY (inicio AT TIME ZONE 'America/Bogota')::date
           ) fechas_por_dia
       ), horas_contadas AS (
         SELECT extract(hour FROM inicio AT TIME ZONE 'America/Bogota')::int AS hora,
                count(*) AS solicitudes
           FROM citas_periodo
          GROUP BY extract(hour FROM inicio AT TIME ZONE 'America/Bogota')::int
       ), horas_grafico AS (
         SELECT COALESCE(
                  jsonb_agg(
                    jsonb_build_object(
                      'categoria', lpad(serie.hora::text, 2, '0') || ':00',
                      'hora', serie.hora,
                      'valor', COALESCE(hc.solicitudes, 0)
                    ) ORDER BY serie.hora
                  ), '[]'::jsonb
                ) AS datos
           FROM generate_series(0, 23) AS serie(hora)
           LEFT JOIN horas_contadas hc USING (hora)
       ), estados_contados AS (
         SELECT estado, count(*) AS solicitudes
           FROM citas_periodo
          GROUP BY estado
       ), estados_grafico AS (
         SELECT COALESCE(
                  jsonb_agg(
                    jsonb_build_object(
                      'categoria', e.estado::text,
                      'valor', COALESCE(ec.solicitudes, 0)
                    ) ORDER BY e.estado
                  ), '[]'::jsonb
                ) AS datos
           FROM unnest(enum_range(NULL::estado_cita)) AS e(estado)
           LEFT JOIN estados_contados ec USING (estado)
       )
       SELECT now() AS consultado_en, p.desde::text AS desde, p.hasta::text AS hasta,
              a.usuarios_con_sesion,
              COALESCE((SELECT jsonb_agg(to_jsonb(ar) ORDER BY ar.rol) FROM actividad_roles ar), '[]'::jsonb)
                AS actividad_por_rol,
              m.total_citas, m.citas_finalizadas, m.citas_no_asistio, m.citas_canceladas,
              m.citas_pendientes, m.citas_agendadas, m.base_rendimiento,
              m.tasa_finalizacion, m.tasa_inasistencia, m.tasa_cancelacion,
              servicios.elementos AS servicios_mas_solicitados,
              fechas.elementos AS fechas_mas_ocupadas,
              horas.elementos AS horas_mas_ocupadas,
              servicios_grafico.datos AS servicios_grafico,
              fechas_grafico.datos AS fechas_grafico,
              horas_grafico.datos AS horas_grafico,
              estados_grafico.datos AS estados_grafico
         FROM parametros p
         CROSS JOIN actividad a
         CROSS JOIN metricas m
         CROSS JOIN servicios
         CROSS JOIN fechas
         CROSS JOIN horas
         CROSS JOIN servicios_grafico
         CROSS JOIN fechas_grafico
         CROSS JOIN horas_grafico
         CROSS JOIN estados_grafico`,
      [
        filtros.desde ?? null,
        filtros.hasta ?? null,
        filtros.servicioId ?? null,
        filtros.aliadoId ?? null,
        filtros.especieId ?? null,
        filtros.estado ?? null,
      ],
    );

    const fila = resultado.rows[0];
    const totalCitas = Number(fila.total_citas);
    const hayCitas = totalCitas > 0;
    const valor = (dato: string | number) => (hayCitas ? Number(dato) : null);
    const tasa = (dato: string | number | null) =>
      dato === null || Number(fila.base_rendimiento) === 0 ? null : Number(dato);

    return {
      periodo: {
        desde: fila.desde,
        hasta: fila.hasta,
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      },
      filtros: {
        servicioId: filtros.servicioId ?? null,
        aliadoId: filtros.aliadoId ?? null,
        especieId: filtros.especieId ?? null,
        estado: filtros.estado ?? null,
      },
      consultadoEn: fila.consultado_en,
      frecuenciaActualizacionSegundos: 60,
      actividadUsuarios: {
        estado: 'DISPONIBLE',
        usuariosConSesion: Number(fila.usuarios_con_sesion),
        porRol: fila.actividad_por_rol,
      },
      serviciosMasSolicitados: {
        estado: hayCitas ? 'DISPONIBLE' : 'SIN_DATOS',
        elementos: hayCitas ? fila.servicios_mas_solicitados : [],
      },
      ocupacion: {
        estado: hayCitas ? 'DISPONIBLE' : 'SIN_DATOS',
        fechasMasOcupadas: hayCitas ? fila.fechas_mas_ocupadas : [],
        horasMasOcupadas: hayCitas ? fila.horas_mas_ocupadas : [],
      },
      rendimiento: {
        estado: hayCitas ? 'DISPONIBLE' : 'SIN_DATOS',
        totalCitas: valor(fila.total_citas),
        citasFinalizadas: valor(fila.citas_finalizadas),
        citasNoAsistio: valor(fila.citas_no_asistio),
        citasCanceladas: valor(fila.citas_canceladas),
        citasPendientes: valor(fila.citas_pendientes),
        citasAgendadas: valor(fila.citas_agendadas),
        baseTasas: valor(fila.base_rendimiento),
        tasaFinalizacion: tasa(fila.tasa_finalizacion),
        tasaInasistencia: tasa(fila.tasa_inasistencia),
        tasaCancelacion: tasa(fila.tasa_cancelacion),
      },
      graficos: {
        estado: hayCitas ? 'DISPONIBLE' : 'SIN_DATOS',
        serviciosMasSolicitados: {
          titulo: 'Citas por servicio',
          datos: hayCitas
            ? fila.servicios_grafico.map((item) => ({
                referenciaId: item.id,
                categoria: item.categoria,
                valor: Number(item.valor),
              }))
            : [],
        },
        citasPorFecha: {
          titulo: 'Citas por fecha',
          datos: hayCitas
            ? fila.fechas_grafico.map((item) => ({ ...item, valor: Number(item.valor) }))
            : [],
        },
        citasPorHora: {
          titulo: 'Citas por hora',
          datos: hayCitas
            ? fila.horas_grafico.map((item) => ({ ...item, valor: Number(item.valor) }))
            : [],
        },
        citasPorEstado: {
          titulo: 'Citas por estado',
          datos: hayCitas
            ? fila.estados_grafico.map((item) => ({ ...item, valor: Number(item.valor) }))
            : [],
        },
      },
    };
  }
}
