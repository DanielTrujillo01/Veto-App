import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

export type PeriodoCitas = {
  tipo: 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
  desde?: string;
  hasta?: string;
};

type ConteosCitas = {
  total_citas: number | string;
  agendadas: number | string;
  finalizadas: number | string;
  canceladas: number | string;
  inasistencias: number | string;
};

@Injectable()
export class CitasAliadoService {
  constructor(private readonly db: DatabaseService) {}

  async consultar(aliadoId: string, periodo: PeriodoCitas) {
    const resultado = await this.db.query<ConteosCitas>(
      `SELECT count(*) FILTER (
                WHERE estado IN ('AGENDADA', 'FINALIZADA', 'CANCELADA', 'NO_ASISTIO')
              )::integer AS total_citas,
              count(*) FILTER (WHERE estado = 'AGENDADA')::integer AS agendadas,
              count(*) FILTER (WHERE estado = 'FINALIZADA')::integer AS finalizadas,
              count(*) FILTER (WHERE estado = 'CANCELADA')::integer AS canceladas,
              count(*) FILTER (WHERE estado = 'NO_ASISTIO')::integer AS inasistencias
         FROM v_citas_reporte
        WHERE aliado_id = $1
          AND ($2::date IS NULL OR (
            inicio >= ($2::date::timestamp AT TIME ZONE 'America/Bogota')
            AND inicio < (($3::date + 1)::timestamp AT TIME ZONE 'America/Bogota')
          ))`,
      [aliadoId, periodo.desde ?? null, periodo.hasta ?? null],
    );
    const fila = resultado.rows[0];
    if (!fila) throw new Error('La consulta de citas no devolvió su fila agregada');

    return {
      periodo: {
        ...periodo,
        ...(periodo.desde && periodo.hasta
          ? { zonaHoraria: 'America/Bogota', limites: 'inclusivos' as const }
          : {}),
      },
      totalCitas: Number(fila.total_citas),
      agendadas: Number(fila.agendadas),
      finalizadas: Number(fila.finalizadas),
      canceladas: Number(fila.canceladas),
      inasistencias: Number(fila.inasistencias),
    };
  }
}
