import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import { MAX_FOTOS_ADOPCION } from '@veto/shared';
import type {
  MascotaAdopcion,
  MascotaAdopcionPublica,
  EstadoModeracion,
  BorradorSolicitudAdopcion,
  DatosPersonalesSolicitud,
  GuardarPasoSolicitudAdopcion,
  SolicitudAdopcionCreada,
  SolicitudAdopcionCancelada,
  SolicitudAdopcionTutor,
  SolicitudAdopcionFundacion,
  SolicitudAdopcionDetalleFundacion,
  SolicitudAdopcionDecision,
  DecisionSolicitudAdopcion,
  EditarMascotaAdopcion,
  FiltrosCatalogoAdopcion,
  PublicarMascotaAdopcion,
} from '@veto/shared';
import type { Consultor } from '../../database/database.service';

interface MascotaAdopcionRow extends QueryResultRow {
  id: string;
  nombre: string;
  especie_id: number;
  edad_meses: number;
  sexo: MascotaAdopcion['sexo'];
  tamano: MascotaAdopcion['tamano'];
  ubicacion: string;
  descripcion: string | null;
  fotos: string[] | null;
  video_url: string | null;
  estado: MascotaAdopcion['estado'];
  creado_en: Date | string;
}

interface MascotaAdopcionPublicaRow extends QueryResultRow {
  id: string;
  nombre: string;
  especie_id: number;
  especie: string;
  edad_meses: number;
  sexo: MascotaAdopcion['sexo'];
  tamano: MascotaAdopcion['tamano'];
  ubicacion: string;
  descripcion: string | null;
  fotos: string[] | null;
  video_url: string | null;
}

function aBorrador(row: {
  mascota_adopcion_id: string;
  datos_personales: Record<string, unknown>;
  hogar: Record<string, unknown>;
  experiencia: Record<string, unknown>;
  motivacion: string | null;
  actualizado_en: Date | string;
}): BorradorSolicitudAdopcion {
  const datosPersonales = Object.keys(row.datos_personales).length
    ? (row.datos_personales as unknown as DatosPersonalesSolicitud)
    : null;
  const hogar = Object.keys(row.hogar).length
    ? (row.hogar as BorradorSolicitudAdopcion['hogar'])
    : null;
  const experiencia = Object.keys(row.experiencia).length
    ? (row.experiencia as unknown as NonNullable<BorradorSolicitudAdopcion['experiencia']>)
    : null;
  const siguientePaso = !datosPersonales
    ? 'datos-personales'
    : !hogar
      ? 'hogar'
      : !experiencia
        ? 'experiencia'
        : row.motivacion === null
          ? 'motivacion'
          : 'enviar';
  return {
    mascotaAdopcionId: row.mascota_adopcion_id,
    datosPersonales,
    hogar,
    experiencia,
    motivacion: row.motivacion,
    actualizadoEn: new Date(row.actualizado_en).toISOString(),
    siguientePaso,
  };
}

function aMascotaPublica(row: MascotaAdopcionPublicaRow): MascotaAdopcionPublica {
  return {
    id: row.id,
    nombre: row.nombre,
    especieId: row.especie_id,
    especie: row.especie,
    edadMeses: row.edad_meses,
    sexo: row.sexo,
    tamano: row.tamano,
    ubicacion: row.ubicacion,
    descripcion: row.descripcion,
    fotos: row.fotos ?? [],
    videoUrl: row.video_url,
  };
}

const COLUMNAS_PUBLICAS = `id, nombre, especie_id, especie, edad_meses, sexo, tamano, ubicacion,
  descripcion, fotos, video_url`;

@Injectable()
export class AdopcionRepository {
  async listarMediosParaModeracion(client: Consultor, estado?: EstadoModeracion) {
    const r = await client.query<{
      id: string;
      mascota_adopcion_id: string;
      mascota: string;
      fundacion_id: string;
      fundacion: string;
      tipo: 'FOTO' | 'VIDEO';
      url: string;
      posicion: number;
      moderacion: EstadoModeracion;
    }>(
      `SELECT mm.id, mm.mascota_adopcion_id, m.nombre AS mascota, a.id AS fundacion_id,
              a.nombre AS fundacion, mm.tipo, mm.url, mm.posicion, mm.moderacion
         FROM mascota_adopcion_media mm
         JOIN mascota_adopcion m ON m.id = mm.mascota_adopcion_id
         JOIN aliado a ON a.id = m.fundacion_id
        WHERE ($1::estado_moderacion IS NULL OR mm.moderacion = $1)
        ORDER BY mm.creado_en DESC, mm.id`,
      [estado ?? null],
    );
    return r.rows.map((row) => ({
      id: row.id,
      mascotaAdopcionId: row.mascota_adopcion_id,
      mascota: row.mascota,
      fundacionId: row.fundacion_id,
      fundacion: row.fundacion,
      tipo: row.tipo,
      url: row.url,
      posicion: row.posicion,
      moderacion: row.moderacion,
    }));
  }

  async cambiarModeracionMedio(client: Consultor, id: string, estado: EstadoModeracion) {
    const r = await client.query<{ id: string; moderacion: EstadoModeracion }>(
      `UPDATE mascota_adopcion_media SET moderacion = $2 WHERE id = $1
       RETURNING id, moderacion`,
      [id, estado],
    );
    return r.rows[0] ?? null;
  }

  async detalleSolicitudDeFundacion(
    client: Consultor,
    solicitudId: string,
    fundacionId: string,
  ): Promise<SolicitudAdopcionDetalleFundacion | null> {
    const resultado = await client.query<{
      id: string;
      mascota_adopcion_id: string;
      mascota_nombre: string;
      estado: SolicitudAdopcionFundacion['estado'];
      datos_personales: SolicitudAdopcionFundacion['datosPersonales'];
      hogar: SolicitudAdopcionFundacion['hogar'];
      experiencia: SolicitudAdopcionFundacion['experiencia'];
      motivacion: string;
      creado_en: Date | string;
      estado_actualizado_en: Date | string;
      calificacion: number | null;
      motivo_decision: string | null;
      decidido_por: string | null;
      decidido_en: Date | string | null;
    }>(
      `SELECT s.id, s.mascota_adopcion_id, m.nombre AS mascota_nombre, s.estado,
              s.datos_personales, s.hogar, s.experiencia, s.motivacion, s.creado_en,
              COALESCE(h.cambiado_en, s.creado_en) AS estado_actualizado_en,
              s.calificacion, s.motivo_decision, s.decidido_por, s.decidido_en
         FROM solicitud_adopcion s
         JOIN mascota_adopcion m ON m.id = s.mascota_adopcion_id
         LEFT JOIN LATERAL (
           SELECT cambiado_en FROM historial_estado
            WHERE entidad = 'solicitud_adopcion' AND entidad_id = s.id
            ORDER BY id DESC LIMIT 1
         ) h ON true
        WHERE s.id = $1 AND m.fundacion_id = $2`,
      [solicitudId, fundacionId],
    );
    const fila = resultado.rows[0];
    if (!fila) return null;
    return {
      id: fila.id,
      mascotaAdopcionId: fila.mascota_adopcion_id,
      mascotaNombre: fila.mascota_nombre,
      estado: fila.estado,
      datosPersonales: fila.datos_personales,
      hogar: fila.hogar,
      experiencia: fila.experiencia,
      motivacion: fila.motivacion,
      creadoEn: new Date(fila.creado_en).toISOString(),
      estadoActualizadoEn: new Date(fila.estado_actualizado_en).toISOString(),
      calificacion: fila.calificacion,
      motivoDecision: fila.motivo_decision,
      decididoPor: fila.decidido_por,
      decididoEn: fila.decidido_en ? new Date(fila.decidido_en).toISOString() : null,
    };
  }

  async bloquearSolicitudDeFundacion(
    client: Consultor,
    solicitudId: string,
    fundacionId: string,
  ): Promise<SolicitudAdopcionFundacion['estado'] | null> {
    const resultado = await client.query<{ estado: SolicitudAdopcionFundacion['estado'] }>(
      `SELECT s.estado
         FROM solicitud_adopcion s
         JOIN mascota_adopcion m ON m.id = s.mascota_adopcion_id
        WHERE s.id = $1 AND m.fundacion_id = $2
        FOR UPDATE OF s`,
      [solicitudId, fundacionId],
    );
    return resultado.rows[0]?.estado ?? null;
  }

  async guardarDecisionSolicitud(
    client: Consultor,
    solicitudId: string,
    usuarioId: string,
    decision: DecisionSolicitudAdopcion,
  ): Promise<SolicitudAdopcionDecision | null> {
    await client.query("SELECT set_config('app.motivo', $1, true)", [decision.motivo ?? '']);
    const resultado = await client.query<{
      id: string;
      estado: SolicitudAdopcionDecision['estado'];
      calificacion: number | null;
      motivo_decision: string | null;
      decidido_por: string;
      decidido_en: Date | string;
    }>(
      `UPDATE solicitud_adopcion
          SET estado = COALESCE($2::estado_solicitud, estado),
              calificacion = COALESCE($3::smallint, calificacion),
              motivo_decision = COALESCE($4::text, motivo_decision),
              decidido_por = $5,
              decidido_en = now()
        WHERE id = $1
        RETURNING id, estado, calificacion, motivo_decision, decidido_por, decidido_en`,
      [
        solicitudId,
        decision.estado ?? null,
        decision.calificacion ?? null,
        decision.motivo ?? null,
        usuarioId,
      ],
    );
    const fila = resultado.rows[0];
    if (!fila) return null;
    return {
      id: fila.id,
      estado: fila.estado,
      calificacion: fila.calificacion,
      motivoDecision: fila.motivo_decision,
      decididoPor: fila.decidido_por,
      decididoEn: new Date(fila.decidido_en).toISOString(),
    };
  }

  async publicacionDeFundacion(
    client: Consultor,
    mascotaId: string,
    fundacionId: string,
  ): Promise<boolean> {
    const resultado = await client.query(
      `SELECT id FROM mascota_adopcion WHERE id = $1 AND fundacion_id = $2`,
      [mascotaId, fundacionId],
    );
    return resultado.rows.length > 0;
  }

  async listarSolicitudesDePublicacion(
    client: Consultor,
    mascotaId: string,
    fundacionId: string,
  ): Promise<SolicitudAdopcionFundacion[]> {
    const resultado = await client.query<{
      id: string;
      mascota_adopcion_id: string;
      mascota_nombre: string;
      estado: SolicitudAdopcionFundacion['estado'];
      datos_personales: SolicitudAdopcionFundacion['datosPersonales'];
      hogar: SolicitudAdopcionFundacion['hogar'];
      experiencia: SolicitudAdopcionFundacion['experiencia'];
      motivacion: string;
      creado_en: Date | string;
      estado_actualizado_en: Date | string;
    }>(
      `SELECT s.id, s.mascota_adopcion_id, m.nombre AS mascota_nombre, s.estado,
              s.datos_personales, s.hogar, s.experiencia, s.motivacion, s.creado_en,
              COALESCE(h.cambiado_en, s.creado_en) AS estado_actualizado_en
         FROM solicitud_adopcion s
         JOIN mascota_adopcion m ON m.id = s.mascota_adopcion_id
         LEFT JOIN LATERAL (
           SELECT cambiado_en
             FROM historial_estado
            WHERE entidad = 'solicitud_adopcion' AND entidad_id = s.id
            ORDER BY id DESC
            LIMIT 1
         ) h ON true
        WHERE s.mascota_adopcion_id = $1 AND m.fundacion_id = $2
        ORDER BY s.creado_en DESC, s.id DESC`,
      [mascotaId, fundacionId],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      mascotaAdopcionId: fila.mascota_adopcion_id,
      mascotaNombre: fila.mascota_nombre,
      estado: fila.estado,
      datosPersonales: fila.datos_personales,
      hogar: fila.hogar,
      experiencia: fila.experiencia,
      motivacion: fila.motivacion,
      creadoEn: new Date(fila.creado_en).toISOString(),
      estadoActualizadoEn: new Date(fila.estado_actualizado_en).toISOString(),
    }));
  }

  async bloquearSolicitudPropia(
    client: Consultor,
    solicitudId: string,
    tutorId: string,
  ): Promise<SolicitudAdopcionTutor['estado'] | null> {
    const resultado = await client.query<{ estado: SolicitudAdopcionTutor['estado'] }>(
      `SELECT estado FROM solicitud_adopcion
        WHERE id = $1 AND tutor_id = $2
        FOR UPDATE`,
      [solicitudId, tutorId],
    );
    return resultado.rows[0]?.estado ?? null;
  }

  async marcarSolicitudCancelada(
    client: Consultor,
    solicitudId: string,
  ): Promise<SolicitudAdopcionCancelada | null> {
    const resultado = await client.query<{ id: string; estado: 'CANCELADA' }>(
      `UPDATE solicitud_adopcion
          SET estado = 'CANCELADA'
        WHERE id = $1
        RETURNING id, estado`,
      [solicitudId],
    );
    const fila = resultado.rows[0];
    if (!fila) return null;
    const historial = await client.query<{ cambiado_en: Date | string }>(
      `SELECT cambiado_en FROM historial_estado
        WHERE entidad = 'solicitud_adopcion' AND entidad_id = $1
        ORDER BY id DESC LIMIT 1`,
      [solicitudId],
    );
    const cambio = historial.rows[0];
    if (!cambio) throw new Error('No se encontró el historial de cancelación de la solicitud');
    return {
      id: fila.id,
      estado: fila.estado,
      estadoActualizadoEn: new Date(cambio.cambiado_en).toISOString(),
    };
  }

  /**
   * Devuelve a DISPONIBLE la mascota de una solicitud aprobada que se canceló, solo si estaba
   * EN_PROCESO y ninguna otra solicitud sigue aprobada o completada para ella.
   */
  async reponerMascotaTrasCancelacion(client: Consultor, solicitudId: string): Promise<void> {
    await client.query(
      `UPDATE mascota_adopcion m
          SET estado = 'DISPONIBLE'
         FROM solicitud_adopcion cancelada
        WHERE cancelada.id = $1
          AND m.id = cancelada.mascota_adopcion_id
          AND m.estado = 'EN_PROCESO'
          AND NOT EXISTS (
            SELECT 1 FROM solicitud_adopcion otra
             WHERE otra.mascota_adopcion_id = m.id
               AND otra.id <> cancelada.id
               AND otra.estado IN ('APROBADA', 'ADOPCION_COMPLETADA')
          )`,
      [solicitudId],
    );
  }

  async listarSolicitudesDelTutor(
    client: Consultor,
    tutorId: string,
  ): Promise<SolicitudAdopcionTutor[]> {
    const resultado = await client.query<{
      id: string;
      mascota_adopcion_id: string;
      mascota_nombre: string;
      estado: SolicitudAdopcionTutor['estado'];
      motivo_decision: string | null;
      creado_en: Date | string;
      estado_actualizado_en: Date | string;
    }>(
      `SELECT s.id, s.mascota_adopcion_id, m.nombre AS mascota_nombre, s.estado,
              s.motivo_decision, s.creado_en,
              COALESCE(h.cambiado_en, s.creado_en) AS estado_actualizado_en
         FROM solicitud_adopcion s
         JOIN mascota_adopcion m ON m.id = s.mascota_adopcion_id
         LEFT JOIN LATERAL (
           SELECT cambiado_en
             FROM historial_estado
            WHERE entidad = 'solicitud_adopcion' AND entidad_id = s.id
            ORDER BY id DESC
            LIMIT 1
         ) h ON true
        WHERE s.tutor_id = $1
        ORDER BY s.creado_en DESC, s.id DESC`,
      [tutorId],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      mascotaAdopcionId: fila.mascota_adopcion_id,
      mascotaNombre: fila.mascota_nombre,
      estado: fila.estado,
      motivoDecision: fila.motivo_decision,
      creadoEn: new Date(fila.creado_en).toISOString(),
      estadoActualizadoEn: new Date(fila.estado_actualizado_en).toISOString(),
    }));
  }

  async publicacionDisponible(client: Consultor, mascotaId: string): Promise<boolean> {
    const resultado = await client.query(
      `SELECT id FROM mascota_adopcion WHERE id = $1 AND estado = 'DISPONIBLE'`,
      [mascotaId],
    );
    return resultado.rows.length > 0;
  }

  async tieneSolicitudActiva(
    client: Consultor,
    mascotaId: string,
    tutorId: string,
  ): Promise<boolean> {
    const resultado = await client.query(
      `SELECT id FROM solicitud_adopcion
        WHERE mascota_adopcion_id = $1 AND tutor_id = $2
          AND estado NOT IN ('CANCELADA', 'RECHAZADA')`,
      [mascotaId, tutorId],
    );
    return resultado.rows.length > 0;
  }

  async obtenerBorrador(
    client: Consultor,
    mascotaId: string,
    tutorId: string,
    bloquear = false,
  ): Promise<BorradorSolicitudAdopcion | null> {
    const resultado = await client.query<{
      mascota_adopcion_id: string;
      datos_personales: Record<string, unknown>;
      hogar: Record<string, unknown>;
      experiencia: Record<string, unknown>;
      motivacion: string | null;
      actualizado_en: Date | string;
    }>(
      `SELECT mascota_adopcion_id, datos_personales, hogar, experiencia, motivacion, actualizado_en
         FROM solicitud_adopcion_borrador
        WHERE mascota_adopcion_id = $1 AND tutor_id = $2${bloquear ? ' FOR UPDATE' : ''}`,
      [mascotaId, tutorId],
    );
    const fila = resultado.rows[0];
    return fila ? aBorrador(fila) : null;
  }

  async guardarPaso(
    client: Consultor,
    mascotaId: string,
    tutorId: string,
    datos: GuardarPasoSolicitudAdopcion,
  ): Promise<BorradorSolicitudAdopcion> {
    const columna =
      datos.paso === 'datos-personales'
        ? 'datos_personales'
        : datos.paso === 'hogar'
          ? 'hogar'
          : datos.paso === 'experiencia'
            ? 'experiencia'
            : 'motivacion';
    const resultado = await client.query<{
      mascota_adopcion_id: string;
      datos_personales: Record<string, unknown>;
      hogar: Record<string, unknown>;
      experiencia: Record<string, unknown>;
      motivacion: string | null;
      actualizado_en: Date | string;
    }>(
      `INSERT INTO solicitud_adopcion_borrador (mascota_adopcion_id, tutor_id, ${columna})
       VALUES ($1, $2, $3)
       ON CONFLICT (mascota_adopcion_id, tutor_id)
       DO UPDATE SET ${columna} = EXCLUDED.${columna}, actualizado_en = now()
       RETURNING mascota_adopcion_id, datos_personales, hogar, experiencia, motivacion, actualizado_en`,
      [
        mascotaId,
        tutorId,
        datos.paso === 'motivacion' ? datos.respuestas.motivacion : datos.respuestas,
      ],
    );
    return aBorrador(resultado.rows[0]);
  }

  async crearSolicitud(
    client: Consultor,
    mascotaId: string,
    tutorId: string,
  ): Promise<SolicitudAdopcionCreada | null> {
    const resultado = await client.query<{
      id: string;
      mascota_adopcion_id: string;
      estado: string;
      creado_en: Date | string;
    }>(
      `INSERT INTO solicitud_adopcion
         (mascota_adopcion_id, tutor_id, datos_personales, hogar, experiencia, motivacion)
       SELECT b.mascota_adopcion_id, b.tutor_id, b.datos_personales,
              b.hogar, b.experiencia, b.motivacion
         FROM solicitud_adopcion_borrador b
         JOIN mascota_adopcion m ON m.id = b.mascota_adopcion_id AND m.estado = 'DISPONIBLE'
        WHERE b.mascota_adopcion_id = $1 AND b.tutor_id = $2 AND b.motivacion IS NOT NULL
          AND b.datos_personales <> '{}'::jsonb
          AND b.datos_personales ?& ARRAY['nombreCompleto', 'telefono', 'cedula', 'direccion']
          AND length(btrim(b.datos_personales->>'nombreCompleto')) > 0
          AND length(btrim(b.datos_personales->>'telefono')) > 0
          AND length(btrim(b.datos_personales->>'cedula')) > 0
          AND length(btrim(b.datos_personales->>'direccion')) > 0
          AND b.hogar <> '{}'::jsonb AND b.experiencia <> '{}'::jsonb
       RETURNING id, mascota_adopcion_id, estado, creado_en`,
      [mascotaId, tutorId],
    );
    const fila = resultado.rows[0];
    if (!fila) return null;
    await client.query(
      `DELETE FROM solicitud_adopcion_borrador
        WHERE mascota_adopcion_id = $1 AND tutor_id = $2`,
      [mascotaId, tutorId],
    );
    return {
      id: fila.id,
      mascotaAdopcionId: fila.mascota_adopcion_id,
      estado: fila.estado,
      creadoEn: new Date(fila.creado_en).toISOString(),
    };
  }

  async obtenerDatosCorreoSolicitud(
    db: Consultor,
    solicitudId: string,
    tutorId: string,
  ): Promise<{ tutor_correo: string; tutor_nombre: string; mascota_nombre: string } | null> {
    const resultado = await db.query<{
      tutor_correo: string;
      tutor_nombre: string;
      mascota_nombre: string;
    }>(
      `SELECT u.correo AS tutor_correo, u.nombre AS tutor_nombre, m.nombre AS mascota_nombre
         FROM solicitud_adopcion s
         JOIN usuario u ON u.id = s.tutor_id
         JOIN mascota_adopcion m ON m.id = s.mascota_adopcion_id
        WHERE s.id = $1 AND s.tutor_id = $2`,
      [solicitudId, tutorId],
    );
    return resultado.rows[0] ?? null;
  }

  async insertar(
    client: PoolClient,
    fundacionId: string,
    datos: PublicarMascotaAdopcion,
  ): Promise<MascotaAdopcion> {
    const r = await client.query<MascotaAdopcionRow>(
      `INSERT INTO mascota_adopcion
         (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, descripcion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, descripcion,
                 estado, creado_en`,
      [
        fundacionId,
        datos.nombre,
        datos.especieId,
        datos.edadMeses,
        datos.sexo,
        datos.tamano,
        datos.ubicacion,
        datos.descripcion ?? null,
      ],
    );
    await this.reemplazarMedios(client, r.rows[0].id, datos);
    return aMascotaAdopcion(r.rows[0], datos);
  }

  async actualizar(
    client: PoolClient,
    publicacionId: string,
    fundacionId: string,
    datos: EditarMascotaAdopcion,
  ): Promise<MascotaAdopcion | null> {
    const r = await client.query<MascotaAdopcionRow>(
      `UPDATE mascota_adopcion
          SET nombre = $3, especie_id = $4, edad_meses = $5, sexo = $6,
              tamano = $7, ubicacion = $8, descripcion = $9
        WHERE id = $1 AND fundacion_id = $2
       RETURNING id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, descripcion,
                 estado, creado_en`,
      [
        publicacionId,
        fundacionId,
        datos.nombre,
        datos.especieId,
        datos.edadMeses,
        datos.sexo,
        datos.tamano,
        datos.ubicacion,
        datos.descripcion ?? null,
      ],
    );
    if (!r.rows[0]) return null;
    await this.reemplazarMedios(client, r.rows[0].id, datos);
    return aMascotaAdopcion(r.rows[0], datos);
  }

  async cambiarEstado(
    client: PoolClient,
    publicacionId: string,
    fundacionId: string,
    estado: MascotaAdopcion['estado'],
  ): Promise<MascotaAdopcion | null> {
    const r = await client.query<MascotaAdopcionRow>(
      `UPDATE mascota_adopcion
          SET estado = $3
        WHERE id = $1 AND fundacion_id = $2
       RETURNING id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, descripcion,
                 estado, creado_en`,
      [publicacionId, fundacionId, estado],
    );
    return r.rows[0] ? aMascotaAdopcion(r.rows[0]) : null;
  }

  async listarDeFundacion(
    client: Consultor,
    fundacionId: string,
    estado?: MascotaAdopcion['estado'],
  ): Promise<MascotaAdopcion[]> {
    const parametros: unknown[] = [fundacionId];
    const filtroEstado = estado ? ' AND m.estado = $2' : '';
    if (estado) parametros.push(estado);
    const r = await client.query<MascotaAdopcionRow>(
      `SELECT m.id, m.nombre, m.especie_id, m.edad_meses, m.sexo, m.tamano, m.ubicacion,
              m.descripcion, m.estado, m.creado_en,
              COALESCE(media.fotos, ARRAY[]::text[]) AS fotos, media.video_url
         FROM mascota_adopcion m
         LEFT JOIN LATERAL (
           SELECT array_agg(mm.url ORDER BY mm.posicion, mm.id)
                    FILTER (WHERE mm.tipo = 'FOTO') AS fotos,
                  max(mm.url) FILTER (WHERE mm.tipo = 'VIDEO') AS video_url
             FROM mascota_adopcion_media mm
            WHERE mm.mascota_adopcion_id = m.id
         ) media ON true
        WHERE m.fundacion_id = $1${filtroEstado}
        ORDER BY m.creado_en DESC, m.id`,
      parametros,
    );
    return r.rows.map((row) => aMascotaAdopcion(row));
  }

  async listarPublicas(
    client: Consultor,
    filtros: FiltrosCatalogoAdopcion = {},
  ): Promise<MascotaAdopcionPublica[]> {
    const condiciones: string[] = [];
    const valores: (number | string)[] = [];
    const agregar = (condicion: string, valor: number | string) => {
      valores.push(valor);
      condiciones.push(condicion.replace('?', `$${valores.length}`));
    };

    if (filtros.especieId !== undefined) agregar('especie_id = ?', filtros.especieId);
    if (filtros.edadMinMeses !== undefined) agregar('edad_meses >= ?', filtros.edadMinMeses);
    if (filtros.edadMaxMeses !== undefined) agregar('edad_meses <= ?', filtros.edadMaxMeses);
    if (filtros.tamano !== undefined) agregar('tamano = ?', filtros.tamano);
    if (filtros.ubicacion !== undefined) agregar('ubicacion = ?', filtros.ubicacion);

    const where = condiciones.length > 0 ? ` WHERE ${condiciones.join(' AND ')}` : '';
    const r = await client.query<MascotaAdopcionPublicaRow>(
      `SELECT ${COLUMNAS_PUBLICAS} FROM v_catalogo_adopcion${where} ORDER BY id`,
      valores,
    );
    return r.rows.map(aMascotaPublica);
  }

  /** Detalle público: solo mascotas DISPONIBLES de fundaciones activas, sin datos de la fundación. */
  async buscarPublica(client: Consultor, id: string): Promise<MascotaAdopcionPublica | null> {
    const r = await client.query<MascotaAdopcionPublicaRow>(
      `SELECT ${COLUMNAS_PUBLICAS} FROM v_catalogo_adopcion WHERE id = $1`,
      [id],
    );
    return r.rows[0] ? aMascotaPublica(r.rows[0]) : null;
  }

  private async reemplazarMedios(
    client: PoolClient,
    publicacionId: string,
    datos: PublicarMascotaAdopcion,
  ): Promise<void> {
    await client.query('DELETE FROM mascota_adopcion_media WHERE mascota_adopcion_id = $1', [
      publicacionId,
    ]);
    for (const [indice, url] of datos.fotos.entries()) {
      await client.query(
        `INSERT INTO mascota_adopcion_media (mascota_adopcion_id, tipo, url, posicion)
         VALUES ($1, 'FOTO', $2, $3)`,
        [publicacionId, url, indice + 1],
      );
    }
    if (datos.videoUrl) {
      await client.query(
        `INSERT INTO mascota_adopcion_media (mascota_adopcion_id, tipo, url, posicion)
         VALUES ($1, 'VIDEO', $2, $3)`,
        [publicacionId, datos.videoUrl, MAX_FOTOS_ADOPCION + 1],
      );
    }
  }
}

function aMascotaAdopcion(
  row: MascotaAdopcionRow,
  medios?: Pick<PublicarMascotaAdopcion, 'fotos' | 'videoUrl'>,
): MascotaAdopcion {
  return {
    id: row.id,
    nombre: row.nombre,
    especieId: row.especie_id,
    edadMeses: row.edad_meses,
    sexo: row.sexo,
    tamano: row.tamano,
    ubicacion: row.ubicacion,
    descripcion: row.descripcion,
    fotos: medios?.fotos ?? row.fotos ?? [],
    videoUrl: medios?.videoUrl ?? row.video_url ?? null,
    estado: row.estado,
    creadoEn: new Date(row.creado_en).toISOString(),
  };
}
