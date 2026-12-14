import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

type Periodo = { desde: string; hasta: string };

type TotalesPiloto = {
  aliados_activos: string | number;
  citas_agendadas: string | number;
  citas_finalizadas: string | number;
  tutores_recurrentes: string | number;
};

@Injectable()
export class IndicadoresPilotoService {
  constructor(private readonly database: DatabaseService) {}

  async consultar(periodo: Periodo) {
    const resultado = await this.database.query<TotalesPiloto>(
      `WITH parametros AS (
         SELECT $1::date AS desde, $2::date AS hasta
       ), citas_periodo AS (
         SELECT c.tutor_id, c.estado
           FROM cita c CROSS JOIN parametros p
          WHERE c.inicio >= (p.desde::timestamp AT TIME ZONE 'America/Bogota')
            AND c.inicio < ((p.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota')
       ), totales_cita AS (
         SELECT count(*) FILTER (WHERE estado = 'AGENDADA') AS citas_agendadas,
                count(*) FILTER (WHERE estado = 'FINALIZADA') AS citas_finalizadas
           FROM citas_periodo
       ), tutores AS (
         SELECT count(*) AS tutores_recurrentes
           FROM (
             SELECT cp.tutor_id
               FROM citas_periodo cp
               JOIN usuario u ON u.id = cp.tutor_id
              WHERE cp.estado = 'AGENDADA' AND u.rol = 'TUTOR' AND u.estado = 'ACTIVA'
              GROUP BY cp.tutor_id
             HAVING count(*) >= 1
           ) recurrentes
       ), aliados AS (
         SELECT count(*) AS aliados_activos
           FROM aliado a
           JOIN usuario u ON u.id = a.usuario_id
           CROSS JOIN parametros p
          WHERE a.estado = 'ACTIVO' AND u.estado = 'ACTIVA'
            AND a.creado_en >= (p.desde::timestamp AT TIME ZONE 'America/Bogota')
            AND a.creado_en < ((p.hasta + 1)::timestamp AT TIME ZONE 'America/Bogota')
       )
       SELECT aliados.aliados_activos, totales_cita.citas_agendadas,
              totales_cita.citas_finalizadas, tutores.tutores_recurrentes
         FROM aliados CROSS JOIN totales_cita CROSS JOIN tutores`,
      [periodo.desde, periodo.hasta],
    );

    const totales = resultado.rows[0];
    return {
      periodo: {
        desde: periodo.desde,
        hasta: periodo.hasta,
        zonaHoraria: 'America/Bogota',
        limites: 'inclusivos',
      },
      indicadores: {
        aliadosActivos: Number(totales.aliados_activos),
        citasAgendadas: Number(totales.citas_agendadas),
        citasFinalizadas: Number(totales.citas_finalizadas),
        tutoresRecurrentes: Number(totales.tutores_recurrentes),
        satisfaccion: {
          disponible: false,
          valor: null,
          razon: 'El indicador de satisfacción no forma parte del contrato vigente de HU-071.',
        },
      },
    };
  }
}
