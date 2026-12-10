import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';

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
          WHERE estado = 'ACTIVO'
          ORDER BY nombre`,
      )
      .then((resultado) => resultado.rows);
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

  /** HU-062: reseñas publicables de cualquier aliado activo para comparar experiencias. */
  async consultarPublicas(aliadoId: string) {
    return this.db.withUser(null, async (client) => {
      const aliado = await client.query<{ id: string }>(
        `SELECT id FROM aliado WHERE id = $1 AND estado = 'ACTIVO'`,
        [aliadoId],
      );
      if (!aliado.rows[0]) throw new NotFoundException('No se encontró el aliado');

      const [resumen, lista] = await Promise.all([
        client.query<{ cantidad: string; promedio: string | null }>(
          `SELECT count(*)::text AS cantidad, round(avg(calificacion)::numeric, 1)::text AS promedio
             FROM resena WHERE aliado_id = $1 AND moderacion = 'PUBLICADO'`,
          [aliadoId],
        ),
        client.query<{
          tutor_nombre: string;
          calificacion: number;
          comentario: string | null;
          creada_en: Date | string;
        }>(
          `SELECT u.nombre AS tutor_nombre, r.calificacion, r.comentario, r.creada_en
             FROM resena r
             JOIN usuario u ON u.id = r.tutor_id
            WHERE r.aliado_id = $1 AND r.moderacion = 'PUBLICADO'
            ORDER BY r.creada_en DESC, r.id DESC`,
          [aliadoId],
        ),
      ]);
      return {
        cantidadResenas: Number(resumen.rows[0]?.cantidad ?? 0),
        promedio: resumen.rows[0]?.promedio === null ? null : Number(resumen.rows[0]?.promedio),
        resenas: lista.rows.map((resena) => ({
          tutorNombre: resena.tutor_nombre,
          calificacion: Number(resena.calificacion),
          comentario: resena.comentario,
          creadaEn: resena.creada_en,
        })),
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
