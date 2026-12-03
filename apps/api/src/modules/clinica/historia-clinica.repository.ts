import { Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import type {
  EncabezadoHistoriaClinica,
  EstadoCita,
  EstadoConsulta,
  GuardarRegistroClinico,
  RegistroClinico,
  SexoAnimal,
} from '@veto/shared';
import type { Consultor } from '../../database/database.service';

interface FilaRegistro extends QueryResultRow {
  id: string;
  cita_id: string;
  mascota_id: string;
  estado: EstadoConsulta;
  motivo_consulta: string;
  descripcion_propietario: string | null;
  estado_mental: string | null;
  condicion_corporal: string | null;
  comportamiento: string | null;
  estado_general: string | null;
  veterinario_id: string;
  veterinario_nombre: string;
  aliado_id: string;
  aliado_nombre: string;
  cita_inicio: Date | string;
  cita_fin: Date | string;
  cita_estado: EstadoCita;
  servicio: string;
  creado_en: Date | string;
  creado_por: string | null;
  actualizado_en: Date | string | null;
  cerrada_en: Date | string | null;
  cerrada_por: string | null;
}

const iso = (fecha: Date | string) => (fecha instanceof Date ? fecha.toISOString() : fecha);
const isoONull = (fecha: Date | string | null) => (fecha === null ? null : iso(fecha));

function aRegistro(f: FilaRegistro): RegistroClinico {
  return {
    id: f.id,
    citaId: f.cita_id,
    mascotaId: f.mascota_id,
    estado: f.estado,
    motivoConsulta: f.motivo_consulta,
    descripcionPropietario: f.descripcion_propietario,
    estadoMental: f.estado_mental,
    condicionCorporal: f.condicion_corporal,
    comportamiento: f.comportamiento,
    estadoGeneral: f.estado_general,
    responsable: { id: f.veterinario_id, nombre: f.veterinario_nombre },
    aliado: { id: f.aliado_id, nombre: f.aliado_nombre },
    cita: {
      inicio: iso(f.cita_inicio),
      fin: iso(f.cita_fin),
      estado: f.cita_estado,
      servicio: f.servicio,
    },
    creadoEn: iso(f.creado_en),
    creadoPor: f.creado_por,
    actualizadoEn: isoONull(f.actualizado_en),
    cerradaEn: isoONull(f.cerrada_en),
    cerradaPor: f.cerrada_por,
  };
}

const SELECT_REGISTRO = `
  SELECT id, cita_id, mascota_id, estado, motivo_consulta, descripcion_propietario, estado_mental,
         condicion_corporal, comportamiento, estado_general, veterinario_id, veterinario_nombre,
         aliado_id, aliado_nombre, cita_inicio, cita_fin, cita_estado, servicio, creado_en,
         creado_por, actualizado_en, cerrada_en, cerrada_por
    FROM v_consulta_detalle`;

interface FilaEncabezado extends QueryResultRow {
  mascota_id: string;
  nombre: string;
  especie: string;
  sexo: SexoAnimal;
  raza: string | null;
  fecha_nacimiento: Date | string | null;
  edad_meses: number | null;
  color: string | null;
  peso_kg: number | string | null;
  chip: string | null;
  tutor_id: string;
  tutor_nombre: string;
  tutor_tipo_documento: string | null;
  tutor_numero_documento: string | null;
  tutor_celular: string;
  tutor_correo: string;
}

/** Fecha (sin hora) como AAAA-MM-DD. */
const fechaSimple = (fecha: Date | string | null) =>
  fecha === null ? null : fecha instanceof Date ? fecha.toISOString().slice(0, 10) : fecha;

/**
 * HU-017: SQL del registro clínico (tabla `consulta`, propia del módulo) y de la historia
 * clínica. Las lecturas usan las vistas v_consulta_detalle, v_historia_clinica_encabezado y
 * v_historial_mascota, así el módulo no hace SQL sobre tablas de otros módulos.
 */
@Injectable()
export class HistoriaClinicaRepository {
  /** Registro clínico de la cita (con bloqueo de la fila si `bloquear`). */
  async buscarPorCita(
    client: Consultor,
    citaId: string,
    bloquear = false,
  ): Promise<RegistroClinico | null> {
    if (bloquear) {
      await client.query('SELECT id FROM consulta WHERE cita_id = $1 FOR UPDATE', [citaId]);
    }
    const r = await client.query<FilaRegistro>(`${SELECT_REGISTRO} WHERE cita_id = $1`, [citaId]);
    return r.rows[0] ? aRegistro(r.rows[0]) : null;
  }

  /** Crea el registro abierto. `creado_por` lo pone la base con el usuario de la transacción. */
  async insertar(
    client: PoolClient,
    datos: GuardarRegistroClinico & { citaId: string; mascotaId: string; veterinarioId: string },
  ): Promise<void> {
    await client.query(
      `INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta,
                             descripcion_propietario, estado_mental, condicion_corporal,
                             comportamiento, estado_general)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        datos.citaId,
        datos.mascotaId,
        datos.veterinarioId,
        datos.motivoConsulta,
        datos.descripcionPropietario,
        datos.estadoMental,
        datos.condicionCorporal,
        datos.comportamiento,
        datos.estadoGeneral,
      ],
    );
  }

  /** Reemplaza la anamnesis y el responsable de un registro abierto. */
  async actualizar(
    client: PoolClient,
    id: string,
    datos: GuardarRegistroClinico & { veterinarioId: string },
  ): Promise<void> {
    await client.query(
      `UPDATE consulta
          SET veterinario_id = $2, motivo_consulta = $3, descripcion_propietario = $4,
              estado_mental = $5, condicion_corporal = $6, comportamiento = $7, estado_general = $8
        WHERE id = $1 AND estado = 'ABIERTA'`,
      [
        id,
        datos.veterinarioId,
        datos.motivoConsulta,
        datos.descripcionPropietario,
        datos.estadoMental,
        datos.condicionCorporal,
        datos.comportamiento,
        datos.estadoGeneral,
      ],
    );
  }

  /** Cierra el registro: queda la fecha y quién lo cerró; desde ahí ya no se edita. */
  async cerrar(client: PoolClient, id: string, usuarioId: string): Promise<void> {
    await client.query(
      `UPDATE consulta SET estado = 'CERRADA', cerrada_en = now(), cerrada_por = $2
        WHERE id = $1 AND estado = 'ABIERTA'`,
      [id, usuarioId],
    );
  }

  async encabezado(
    client: Consultor,
    mascotaId: string,
  ): Promise<EncabezadoHistoriaClinica | null> {
    const r = await client.query<FilaEncabezado>(
      'SELECT * FROM v_historia_clinica_encabezado WHERE mascota_id = $1',
      [mascotaId],
    );
    const f = r.rows[0];
    if (!f) return null;
    return {
      mascota: {
        id: f.mascota_id,
        nombre: f.nombre,
        especie: f.especie,
        sexo: f.sexo,
        raza: f.raza,
        fechaNacimiento: fechaSimple(f.fecha_nacimiento),
        edadMeses: f.edad_meses,
        color: f.color,
        pesoKg: f.peso_kg === null ? null : Number(f.peso_kg),
        chip: f.chip,
      },
      tutor: {
        id: f.tutor_id,
        nombre: f.tutor_nombre,
        tipoDocumento: f.tutor_tipo_documento,
        numeroDocumento: f.tutor_numero_documento,
        celular: f.tutor_celular,
        correo: f.tutor_correo,
      },
    };
  }

  /** Atenciones (citas finalizadas) de la mascota, de la más reciente a la más antigua. */
  async atenciones(client: Consultor, mascotaId: string) {
    const r = await client.query<{
      cita_id: string;
      fecha: Date | string;
      servicio: string;
      aliado: string;
      veterinario: string | null;
      recomendaciones: string | null;
    }>(
      // HU-035: la vista tiene todas las citas cerradas con su estado; la historia clínica solo
      // muestra las atenciones realizadas (FINALIZADA).
      `SELECT cita_id, fecha, servicio, aliado, veterinario, recomendaciones
         FROM v_historial_mascota
        WHERE mascota_id = $1 AND estado = 'FINALIZADA'
        ORDER BY fecha DESC, cita_id`,
      [mascotaId],
    );
    return r.rows.map((f) => ({
      citaId: f.cita_id,
      fecha: iso(f.fecha),
      servicio: f.servicio,
      aliado: f.aliado,
      veterinario: f.veterinario,
      recomendaciones: f.recomendaciones,
    }));
  }

  /**
   * HU-011: eventos del historial de la mascota (todas las citas ya cerradas con su estado real,
   * HU-035), del más reciente al más antiguo.
   */
  async eventos(client: Consultor, mascotaId: string) {
    const r = await client.query<{
      cita_id: string;
      fecha: Date | string;
      estado: 'FINALIZADA' | 'NO_ASISTIO' | 'CANCELADA';
      servicio: string;
      aliado: string;
      veterinario: string | null;
      recomendaciones: string | null;
    }>(
      `SELECT cita_id, fecha, estado, servicio, aliado, veterinario, recomendaciones
         FROM v_historial_mascota
        WHERE mascota_id = $1
        ORDER BY fecha DESC, cita_id`,
      [mascotaId],
    );
    return r.rows.map((f) => ({
      citaId: f.cita_id,
      fecha: iso(f.fecha),
      estado: f.estado,
      servicio: f.servicio,
      aliado: f.aliado,
      veterinario: f.veterinario,
      recomendaciones: f.estado === 'FINALIZADA' ? f.recomendaciones : null,
    }));
  }

  /** Todos los registros clínicos de la mascota. */
  async registrosDeMascota(client: Consultor, mascotaId: string): Promise<RegistroClinico[]> {
    const r = await client.query<FilaRegistro>(`${SELECT_REGISTRO} WHERE mascota_id = $1`, [
      mascotaId,
    ]);
    return r.rows.map(aRegistro);
  }
}
