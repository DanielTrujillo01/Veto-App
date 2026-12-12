import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { EstadoModeracion } from '@veto/shared';
import { DatabaseService, type Consultor } from '../../database/database.service';
import type { PoolClient } from 'pg';

type ResenaRow = {
  id: string;
  cita_id: string;
  aliado_id: string;
  calificacion: number;
  comentario: string | null;
  moderacion: string;
  creada_en: Date | string;
  actualizada_en: Date | string;
};

type CitaRow = { estado: string; resena_id: string | null } & Partial<ResenaRow>;

const seleccionarCitaPropia = `
  SELECT c.estado, r.id AS resena_id, r.cita_id, r.aliado_id, r.calificacion,
         r.comentario, r.moderacion, r.creada_en, r.actualizada_en
    FROM cita c
    LEFT JOIN resena r ON r.cita_id = c.id
   WHERE c.id = $1 AND c.tutor_id = $2`;

function mapearResena(fila: Partial<ResenaRow> & { id?: string }): ResenaRow | null {
  if (!fila.id || !fila.cita_id || !fila.aliado_id || fila.calificacion === undefined) return null;
  return {
    id: fila.id,
    cita_id: fila.cita_id,
    aliado_id: fila.aliado_id,
    calificacion: Number(fila.calificacion),
    comentario: fila.comentario ?? null,
    moderacion: fila.moderacion ?? 'PUBLICADO',
    creada_en: fila.creada_en ?? new Date(0),
    actualizada_en: fila.actualizada_en ?? new Date(0),
  };
}

function serializar(fila: ResenaRow) {
  return {
    id: fila.id,
    citaId: fila.cita_id,
    aliadoId: fila.aliado_id,
    calificacion: Number(fila.calificacion),
    comentario: fila.comentario,
    moderacion: fila.moderacion,
    creadaEn: fila.creada_en,
    actualizadaEn: fila.actualizada_en,
  };
}

@Injectable()
export class ResenasService {
  constructor(private readonly db: DatabaseService) {}

  /** Reseñas del tutor autenticado para el apartado «Mis reseñas». */
  async listarPropias(usuarioId: string) {
    return this.db.withUser(usuarioId, async (client) => {
      const resultado = await client.query<{
        cita_id: string;
        aliado_nombre: string;
        servicio_nombre: string;
        mascota_nombre: string;
        inicio: Date | string;
        calificacion: number;
        comentario: string | null;
        moderacion: string;
        actualizada_en: Date | string;
      }>(
        `SELECT r.cita_id, a.nombre AS aliado_nombre, s.nombre AS servicio_nombre,
                m.nombre AS mascota_nombre, c.inicio, r.calificacion, r.comentario,
                r.moderacion, r.actualizada_en
           FROM resena r
           JOIN cita c ON c.id = r.cita_id
           JOIN aliado a ON a.id = r.aliado_id
           JOIN servicio s ON s.id = c.servicio_id
           JOIN mascota m ON m.id = c.mascota_id
          WHERE r.tutor_id = $1
          ORDER BY r.actualizada_en DESC, r.id DESC`,
        [usuarioId],
      );
      return resultado.rows.map((resena) => ({
        citaId: resena.cita_id,
        aliadoNombre: resena.aliado_nombre,
        servicioNombre: resena.servicio_nombre,
        mascotaNombre: resena.mascota_nombre,
        fecha: new Date(resena.inicio).toISOString(),
        calificacion: Number(resena.calificacion),
        comentario: resena.comentario,
        moderacion: resena.moderacion,
        actualizadaEn: new Date(resena.actualizada_en).toISOString(),
      }));
    });
  }

  /** Aliados comparables para el directorio de reseñas (los identificadores son solo internos). */
  listarAliadosActivos() {
    return this.db
      .query<{ id: string; nombre: string; descripcion: string | null; tipo: string }>(
        `SELECT id, nombre, descripcion, tipo
           FROM aliado
          WHERE estado = 'ACTIVO' AND tipo <> 'FUNDACION'
          ORDER BY nombre`,
      )
      .then((resultado) => resultado.rows);
  }

  /** HU-063: cola administrativa, sin exponer identidad personal del tutor. */
  async listarParaModeracion(client: Consultor, estado?: EstadoModeracion) {
    const resultado = await client.query<{
      id: string;
      aliado_nombre: string;
      calificacion: number;
      comentario: string | null;
      moderacion: EstadoModeracion;
      creada_en: Date | string;
    }>(
      `SELECT r.id, a.nombre AS aliado_nombre, r.calificacion, r.comentario,
              r.moderacion, r.creada_en
         FROM resena r
         JOIN aliado a ON a.id = r.aliado_id
        WHERE ($1::estado_moderacion IS NULL OR r.moderacion = $1)
        ORDER BY r.creada_en DESC, r.id DESC`,
      [estado ?? null],
    );
    return resultado.rows.map((resena) => ({
      id: resena.id,
      aliadoNombre: resena.aliado_nombre,
      calificacion: Number(resena.calificacion),
      comentario: resena.comentario,
      moderacion: resena.moderacion,
      creadaEn: new Date(resena.creada_en).toISOString(),
    }));
  }

  /**
   * HU-063: actualiza el estado de la reseña dentro de la transacción administrativa.
   * No toca `actualizada_en`, que refleja la última edición del tutor; la fecha de la decisión
   * queda en `accion_admin`.
   */
  async cambiarModeracion(client: Consultor, id: string, estado: EstadoModeracion) {
    const resultado = await client.query<{ id: string; moderacion: EstadoModeracion }>(
      `UPDATE resena
          SET moderacion = $2
        WHERE id = $1
        RETURNING id, moderacion`,
      [id, estado],
    );
    const resena = resultado.rows[0];
    if (!resena) throw new NotFoundException('No se encontró la reseña');
    return { id: resena.id, moderacion: resena.moderacion };
  }

  async consultarPropia(usuarioId: string, citaId: string) {
    return this.db.withUser(usuarioId, async (client) => {
      const resultado = await client.query<CitaRow>(seleccionarCitaPropia, [citaId, usuarioId]);
      const cita = resultado.rows[0];
      if (!cita) throw new NotFoundException('No se encontró la cita');
      const resena = mapearResena({ ...cita, id: cita.resena_id ?? undefined });
      return { elegible: cita.estado === 'FINALIZADA', resena: resena ? serializar(resena) : null };
    });
  }

  async crear(usuarioId: string, citaId: string, calificacion: number, comentario: string | null) {
    return this.db.withUser(usuarioId, async (client) => {
      const cita = await this.bloquearCitaPropia(client, usuarioId, citaId);
      if (cita.estado !== 'FINALIZADA') {
        throw new ConflictException('Solo puedes reseñar una cita finalizada');
      }
      try {
        const resultado = await client.query<ResenaRow>(
          `INSERT INTO resena (cita_id, tutor_id, aliado_id, calificacion, comentario)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, cita_id, aliado_id, calificacion, comentario, moderacion, creada_en, actualizada_en`,
          [citaId, usuarioId, cita.aliado_id, calificacion, comentario],
        );
        return { resena: serializar(resultado.rows[0]) };
      } catch (error) {
        if (esDuplicado(error)) throw new ConflictException('Esta cita ya tiene una reseña');
        throw error;
      }
    });
  }

  async editar(usuarioId: string, citaId: string, calificacion: number, comentario: string | null) {
    return this.db.withUser(usuarioId, async (client) => {
      const cita = await this.bloquearCitaPropia(client, usuarioId, citaId);
      if (cita.estado !== 'FINALIZADA') {
        throw new ConflictException('Solo puedes editar la reseña de una cita finalizada');
      }
      const resultado = await client.query<ResenaRow>(
        `UPDATE resena
            SET calificacion = $3, comentario = $4, actualizada_en = now()
          WHERE cita_id = $1 AND tutor_id = $2
          RETURNING id, cita_id, aliado_id, calificacion, comentario, moderacion, creada_en, actualizada_en`,
        [citaId, usuarioId, calificacion, comentario],
      );
      const resena = resultado.rows[0];
      if (!resena) throw new NotFoundException('No existe una reseña propia para esta cita');
      return { resena: serializar(resena) };
    });
  }

  /** HU-062: reseñas públicas y resumen de un aliado con perfil visible para tutores. */
  async consultarPublicas(aliadoId: string) {
    return this.db.withUser(null, async (client) => {
      // Un único statement mantiene lista, conteo y promedio en el mismo snapshot de PostgreSQL.
      // La visibilidad replica GET /aliados/:aliadoId: solo aliados activos con perfil público.
      const resultado = await client.query<{
        aliado_id: string;
        cantidad: number | string;
        promedio: number | string | null;
        resena_id: string | null;
        tutor_nombre: string | null;
        calificacion: number | null;
        comentario: string | null;
        creada_en: Date | string | null;
      }>(
        `WITH aliado_visible AS (
           SELECT id FROM aliado
            WHERE id = $1 AND estado = 'ACTIVO' AND tipo <> 'FUNDACION'
         ), resenas_publicables AS (
           SELECT r.id, r.calificacion, r.comentario, r.creada_en, u.nombre AS tutor_nombre
             FROM resena r
             JOIN aliado_visible a ON a.id = r.aliado_id
             JOIN usuario u ON u.id = r.tutor_id
            WHERE r.moderacion = 'PUBLICADO'
         ), resumen AS (
           SELECT count(*)::integer AS cantidad,
                  round(avg(calificacion)::numeric, 1) AS promedio
             FROM resenas_publicables
         )
         SELECT a.id AS aliado_id, resumen.cantidad, resumen.promedio,
                r.id AS resena_id, r.tutor_nombre, r.calificacion, r.comentario, r.creada_en
           FROM aliado_visible a
           CROSS JOIN resumen
           LEFT JOIN resenas_publicables r ON true
          ORDER BY r.creada_en DESC NULLS LAST, r.id DESC`,
        [aliadoId],
      );
      const primeraFila = resultado.rows[0];
      if (!primeraFila) throw new NotFoundException('El aliado no existe o no está disponible');

      return {
        aliadoId: primeraFila.aliado_id,
        cantidadResenas: Number(primeraFila.cantidad),
        promedio: primeraFila.promedio === null ? null : Number(primeraFila.promedio),
        resenas: resultado.rows.flatMap((resena) =>
          resena.resena_id === null
            ? []
            : [
                {
                  tutorNombre: resena.tutor_nombre,
                  calificacion: Number(resena.calificacion),
                  comentario: resena.comentario,
                  creadaEn: resena.creada_en,
                },
              ],
        ),
      };
    });
  }

  /** HU-064: el total incluye todos los estados; solo PUBLICADO se muestra y promedia. */
  async consultarRecibidas(aliadoId: string) {
    return this.db.withUser(null, async (client) => {
      const resultado = await client.query<{
        cantidad_total: number | string;
        promedio_publicado: number | string | null;
        resena_id: string | null;
        tutor_nombre: string | null;
        calificacion: number | null;
        comentario: string | null;
        creada_en: Date | string | null;
      }>(
        `WITH resumen AS (
           SELECT count(*)::integer AS cantidad_total,
                  round(avg(calificacion) FILTER (WHERE moderacion = 'PUBLICADO')::numeric, 1) AS promedio_publicado
             FROM resena
            WHERE aliado_id = $1
         ), publicadas AS (
           SELECT r.id, r.calificacion, r.comentario, r.creada_en, u.nombre AS tutor_nombre
             FROM resena r
             JOIN usuario u ON u.id = r.tutor_id
            WHERE r.aliado_id = $1 AND r.moderacion = 'PUBLICADO'
         )
         SELECT resumen.cantidad_total, resumen.promedio_publicado,
                publicadas.id AS resena_id, publicadas.tutor_nombre, publicadas.calificacion,
                publicadas.comentario, publicadas.creada_en
           FROM resumen
           LEFT JOIN publicadas ON true
          ORDER BY publicadas.creada_en DESC NULLS LAST, publicadas.id DESC`,
        [aliadoId],
      );
      const primeraFila = resultado.rows[0];
      return {
        resumen: {
          cantidadResenas: Number(primeraFila?.cantidad_total ?? 0),
          promedioPublicado:
            primeraFila?.promedio_publicado == null ? null : Number(primeraFila.promedio_publicado),
        },
        resenas: resultado.rows.flatMap((resena) =>
          resena.resena_id == null
            ? []
            : [
                {
                  tutorNombre: resena.tutor_nombre,
                  calificacion: Number(resena.calificacion),
                  comentario: resena.comentario,
                  creadaEn: resena.creada_en,
                },
              ],
        ),
      };
    });
  }

  private async bloquearCitaPropia(client: PoolClient, usuarioId: string, citaId: string) {
    const resultado = await client.query<{ estado: string; aliado_id: string }>(
      `SELECT estado, aliado_id FROM cita WHERE id = $1 AND tutor_id = $2 FOR UPDATE`,
      [citaId, usuarioId],
    );
    const cita = resultado.rows[0];
    if (!cita) throw new NotFoundException('No se encontró la cita');
    return cita;
  }
}

function esDuplicado(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === '23505'
  );
}
