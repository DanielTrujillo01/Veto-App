import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import type {
  AgregarFotoConsulta,
  AnotacionConsulta,
  ControlSeguimiento,
  ConsultaDetalle,
  ConsultaResumen,
  CrearConsulta,
  CrearAnotacionConsulta,
  EstadoConsulta,
  FotoConsulta,
  RegistrarAnamnesis,
  RegistrarPlanClinico,
} from '@veto/shared';
import type { Consultor } from '../../database/database.service';

interface FilaConsulta extends QueryResultRow {
  id: string;
  cita_id: string;
  cita_inicio: Date | string;
  cita_fin: Date | string;
  servicio: string;
  mascota_id: string;
  mascota_nombre: string;
  especie: string;
  motivo_consulta: string;
  descripcion_propietario: string | null;
  estado_mental: string | null;
  condicion_corporal: string | null;
  comportamiento: string | null;
  estado_general: string | null;
  signos_clinicos_id: string | null;
  peso_kg: number | string | null;
  temperatura_c: number | string | null;
  frecuencia_cardiaca: number | null;
  frecuencia_respiratoria: number | null;
  pulso: string | null;
  mucosas: string | null;
  llenado_capilar_seg: number | string | null;
  glucemia_mg_dl: number | string | null;
  presion_arterial: string | null;
  signos_clinicos_creado_en: Date | string | null;
  plan_clinico_id: string | null;
  lista_problemas: string | null;
  diagnostico_presuntivo: string | null;
  tratamiento: string | null;
  examenes: string | null;
  observaciones: string | null;
  plan_clinico_creado_en: Date | string | null;
  plan_clinico_actualizado_en: Date | string | null;
  estado: EstadoConsulta;
  cerrada_en: Date | string | null;
  cerrada_por: string | null;
  cerrada_por_nombre: string | null;
  creado_en: Date | string;
}

const aTexto = (fecha: Date | string): string =>
  fecha instanceof Date ? fecha.toISOString() : fecha;

function aResumen(f: FilaConsulta): ConsultaResumen {
  return {
    id: f.id,
    citaId: f.cita_id,
    fecha: aTexto(f.cita_inicio),
    servicio: f.servicio,
    mascota: { id: f.mascota_id, nombre: f.mascota_nombre, especie: f.especie },
    motivoConsulta: f.motivo_consulta,
    estado: f.estado,
    cerradaEn: f.cerrada_en ? aTexto(f.cerrada_en) : null,
  };
}

function aDetalle(f: FilaConsulta): ConsultaDetalle {
  return {
    ...aResumen(f),
    citaFin: aTexto(f.cita_fin),
    cerradaPor: f.cerrada_por ?? null,
    cerradaPorNombre: f.cerrada_por_nombre ?? null,
    descripcionPropietario: f.descripcion_propietario,
    estadoMental: f.estado_mental,
    condicionCorporal: f.condicion_corporal,
    comportamiento: f.comportamiento,
    estadoGeneral: f.estado_general,
    signosClinicos: f.signos_clinicos_id
      ? {
          id: f.signos_clinicos_id,
          pesoKg: aNumero(f.peso_kg),
          temperaturaC: aNumero(f.temperatura_c),
          frecuenciaCardiaca: f.frecuencia_cardiaca,
          frecuenciaRespiratoria: f.frecuencia_respiratoria,
          pulso: f.pulso,
          mucosas: f.mucosas,
          llenadoCapilarSeg: aNumero(f.llenado_capilar_seg),
          glucemiaMgDl: aNumero(f.glucemia_mg_dl),
          presionArterial: f.presion_arterial,
          creadoEn: aTexto(f.signos_clinicos_creado_en as Date | string),
        }
      : null,
    planClinico: f.plan_clinico_id
      ? {
          id: f.plan_clinico_id,
          listaProblemas: f.lista_problemas as string,
          diagnosticoPresuntivo: f.diagnostico_presuntivo as string,
          tratamiento: f.tratamiento,
          examenes: f.examenes,
          observaciones: f.observaciones,
          creadoEn: aTexto(f.plan_clinico_creado_en as Date | string),
          actualizadoEn: aTexto(f.plan_clinico_actualizado_en as Date | string),
        }
      : null,
    creadaEn: aTexto(f.creado_en),
  };
}

const aNumero = (valor: number | string | null): number | null =>
  valor === null ? null : Number(valor);

const COLUMNAS = `id, cita_id, cita_inicio, cita_fin, servicio, mascota_id, mascota_nombre, especie,
       motivo_consulta, descripcion_propietario, estado_mental, condicion_corporal, comportamiento,
  estado_general, estado, cerrada_en, creado_en, signos_clinicos_id, peso_kg, temperatura_c,
  frecuencia_cardiaca, frecuencia_respiratoria, pulso, mucosas, llenado_capilar_seg,
  glucemia_mg_dl, presion_arterial, signos_clinicos_creado_en, plan_clinico_id,
  lista_problemas, diagnostico_presuntivo, tratamiento, examenes, observaciones,
  plan_clinico_creado_en, plan_clinico_actualizado_en, cerrada_por`;

/**
 * SQL de las consultas. Todas las lecturas filtran por `veterinario_id`: la autorización vive en
 * la propia consulta SQL, así que una consulta ajena nunca llega a la capa de servicio.
 * Lee de la vista v_consulta_detalle (no hace SQL sobre tablas de otros módulos).
 */
@Injectable()
export class ConsultasRepository {
  async cerrar(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    usuarioId: string,
  ): Promise<boolean> {
    const resultado = await db.query(
      `UPDATE consulta
          SET estado = 'CERRADA', cerrada_en = now(), cerrada_por = $3
        WHERE id = $1 AND veterinario_id = $2 AND estado = 'ABIERTA'
        RETURNING id`,
      [consultaId, veterinarioId, usuarioId],
    );
    return (resultado.rowCount ?? 0) > 0;
  }

  async crearAnotacion(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    autorId: string,
    datos: CrearAnotacionConsulta,
  ): Promise<AnotacionConsulta | null> {
    const resultado = await db.query<{
      id: string;
      consulta_id: string;
      autor_id: string;
      autor_nombre: string;
      campo: string;
      texto: string;
      creado_en: Date | string;
    }>(
      `WITH consulta_cerrada AS (
         SELECT id
           FROM consulta
          WHERE id = $1 AND veterinario_id = $2 AND estado = 'CERRADA'
          FOR UPDATE
       )
       INSERT INTO consulta_anotacion (consulta_id, autor_id, campo, texto)
       SELECT id, $3, $4, $5 FROM consulta_cerrada
       RETURNING id, consulta_id, autor_id, campo, texto, creado_en,
                 (SELECT u.nombre FROM usuario u WHERE u.id = autor_id) AS autor_nombre`,
      [consultaId, veterinarioId, autorId, datos.campo, datos.texto],
    );
    const fila = resultado.rows[0];
    return fila
      ? {
          id: fila.id,
          consultaId: fila.consulta_id,
          campo: fila.campo,
          texto: fila.texto,
          autorId: fila.autor_id,
          autorNombre: fila.autor_nombre,
          creadoEn: aTexto(fila.creado_en),
        }
      : null;
  }

  async listarAnotaciones(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<AnotacionConsulta[]> {
    const resultado = await db.query<{
      id: string;
      consulta_id: string;
      campo: string;
      texto: string;
      autor_id: string;
      autor_nombre: string;
      creado_en: Date | string;
    }>(
      `SELECT a.id, a.consulta_id, a.campo, a.texto, a.autor_id, u.nombre AS autor_nombre, a.creado_en
         FROM consulta_anotacion a
         JOIN consulta q ON q.id = a.consulta_id
         JOIN usuario u ON u.id = a.autor_id
        WHERE a.consulta_id = $1 AND q.veterinario_id = $2
        ORDER BY a.creado_en, a.id`,
      [consultaId, veterinarioId],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      consultaId: fila.consulta_id,
      campo: fila.campo,
      texto: fila.texto,
      autorId: fila.autor_id,
      autorNombre: fila.autor_nombre,
      creadoEn: aTexto(fila.creado_en),
    }));
  }

  async datosParaControl(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<{ aliadoId: string; mascotaId: string; estado: EstadoConsulta } | null> {
    const resultado = await db.query<{
      aliado_id: string;
      mascota_id: string;
      estado: EstadoConsulta;
    }>(
      `SELECT c.aliado_id, q.mascota_id, q.estado
         FROM consulta q
         JOIN cita c ON c.id = q.cita_id
        WHERE q.id = $1 AND q.veterinario_id = $2`,
      [consultaId, veterinarioId],
    );
    const fila = resultado.rows[0];
    return fila
      ? { aliadoId: fila.aliado_id, mascotaId: fila.mascota_id, estado: fila.estado }
      : null;
  }

  async insertarControl(
    db: Consultor,
    consultaId: string,
    bloqueoId: string,
    existente?: { id: string; creadoEn: Date | string },
  ): Promise<string> {
    const resultado = existente
      ? await db.query<{ id: string }>(
          `INSERT INTO consulta_control (id, consulta_id, bloqueo_id, creado_en, actualizado_en)
           VALUES ($1, $2, $3, $4, now()) RETURNING id`,
          [existente.id, consultaId, bloqueoId, existente.creadoEn],
        )
      : await db.query<{ id: string }>(
          `INSERT INTO consulta_control (consulta_id, bloqueo_id)
           VALUES ($1, $2) RETURNING id`,
          [consultaId, bloqueoId],
        );
    return resultado.rows[0].id;
  }

  async borrarControl(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    controlId: string,
  ): Promise<{ id: string; bloqueoId: string; creadoEn: Date | string } | null> {
    const resultado = await db.query<{
      id: string;
      bloqueo_id: string;
      creado_en: Date | string;
    }>(
      `DELETE FROM consulta_control cc
        USING consulta q
        WHERE cc.id = $1 AND cc.consulta_id = $2
          AND q.id = cc.consulta_id AND q.veterinario_id = $3
        RETURNING cc.id, cc.bloqueo_id, cc.creado_en`,
      [controlId, consultaId, veterinarioId],
    );
    const fila = resultado.rows[0];
    return fila ? { id: fila.id, bloqueoId: fila.bloqueo_id, creadoEn: fila.creado_en } : null;
  }

  async listarControles(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<ControlSeguimiento[]> {
    const resultado = await db.query<{
      id: string;
      consulta_id: string;
      mascota_id: string;
      inicio: Date | string;
      fin: Date | string;
      creado_en: Date | string;
      actualizado_en: Date | string;
    }>(
      `SELECT cc.id, cc.consulta_id, q.mascota_id, b.inicio, b.fin,
              cc.creado_en, cc.actualizado_en
         FROM consulta_control cc
         JOIN consulta q ON q.id = cc.consulta_id
         JOIN bloqueo_agenda b ON b.id = cc.bloqueo_id
        WHERE cc.consulta_id = $1 AND q.veterinario_id = $2
        ORDER BY b.inicio, cc.id`,
      [consultaId, veterinarioId],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      consultaId: fila.consulta_id,
      mascotaId: fila.mascota_id,
      fechaControl: aTexto(fila.inicio),
      fin: aTexto(fila.fin),
      creadoEn: aTexto(fila.creado_en),
      actualizadoEn: aTexto(fila.actualizado_en),
    }));
  }

  async agregarFoto(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    datos: AgregarFotoConsulta,
  ): Promise<FotoConsulta | null> {
    const resultado = await db.query<{
      id: string;
      url: string;
    }>(
      `WITH consulta_abierta AS (
         SELECT id
           FROM consulta
          WHERE id = $1 AND veterinario_id = $2 AND estado = 'ABIERTA'
          FOR UPDATE
       )
       INSERT INTO consulta_media (consulta_id, url)
       SELECT id, $3 FROM consulta_abierta
       RETURNING id, url`,
      [consultaId, veterinarioId, datos.url],
    );
    const fila = resultado.rows[0];
    return fila
      ? {
          id: fila.id,
          url: fila.url,
        }
      : null;
  }

  async listarFotos(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<FotoConsulta[]> {
    const resultado = await db.query<{
      id: string;
      url: string;
    }>(
      `SELECT media.id, media.url
         FROM consulta_media media
         JOIN consulta c ON c.id = media.consulta_id
        WHERE media.consulta_id = $1 AND c.veterinario_id = $2
        ORDER BY media.id`,
      [consultaId, veterinarioId],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      url: fila.url,
    }));
  }

  async guardarPlanClinico(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    datos: RegistrarPlanClinico,
  ): Promise<boolean> {
    const resultado = await db.query(
      `WITH consulta_abierta AS (
         SELECT id
           FROM consulta
          WHERE id = $1 AND veterinario_id = $2 AND estado = 'ABIERTA'
          FOR UPDATE
       )
       INSERT INTO consulta_plan_clinico
         (consulta_id, lista_problemas, diagnostico_presuntivo, tratamiento, examenes, observaciones)
       SELECT id, $3, $4, $5, $6, $7 FROM consulta_abierta
       ON CONFLICT (consulta_id) DO UPDATE SET
         lista_problemas = EXCLUDED.lista_problemas,
         diagnostico_presuntivo = EXCLUDED.diagnostico_presuntivo,
         tratamiento = EXCLUDED.tratamiento,
         examenes = EXCLUDED.examenes,
         observaciones = EXCLUDED.observaciones,
         actualizado_en = now()`,
      [
        consultaId,
        veterinarioId,
        datos.listaProblemas,
        datos.diagnosticoPresuntivo,
        datos.tratamiento ?? null,
        datos.examenes ?? null,
        datos.observaciones ?? null,
      ],
    );
    return (resultado.rowCount ?? 0) > 0;
  }

  async crear(
    db: Consultor,
    datos: {
      citaId: string;
      mascotaId: string;
      veterinarioId: string;
      datos: CrearConsulta;
    },
  ): Promise<string> {
    const resultado = await db.query<{ id: string }>(
      `INSERT INTO consulta
         (cita_id, mascota_id, veterinario_id, motivo_consulta, descripcion_propietario,
          estado_mental, condicion_corporal, comportamiento, estado_general)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        datos.citaId,
        datos.mascotaId,
        datos.veterinarioId,
        datos.datos.motivoConsulta,
        datos.datos.descripcionPropietario ?? null,
        datos.datos.estadoMental ?? null,
        datos.datos.condicionCorporal ?? null,
        datos.datos.comportamiento ?? null,
        datos.datos.estadoGeneral ?? null,
      ],
    );
    const consultaId = resultado.rows[0].id;
    return consultaId;
  }

  async guardarAnamnesis(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    datos: RegistrarAnamnesis,
  ): Promise<boolean> {
    return this.guardarSignosClinicos(db, consultaId, veterinarioId, datos);
  }

  private async guardarSignosClinicos(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
    datos: RegistrarAnamnesis,
  ): Promise<boolean> {
    const resultado = await db.query(
      `INSERT INTO consulta_signos_clinicos
         (consulta_id, peso_kg, temperatura_c, frecuencia_cardiaca, frecuencia_respiratoria,
          pulso, mucosas, llenado_capilar_seg, glucemia_mg_dl, presion_arterial)
       SELECT c.id, $3, $4, $5, $6, $7, $8, $9, $10, $11
         FROM consulta c
        WHERE c.id = $1 AND c.veterinario_id = $2 AND c.estado = 'ABIERTA'
       ON CONFLICT (consulta_id) DO UPDATE SET
         peso_kg = EXCLUDED.peso_kg,
         temperatura_c = EXCLUDED.temperatura_c,
         frecuencia_cardiaca = EXCLUDED.frecuencia_cardiaca,
         frecuencia_respiratoria = EXCLUDED.frecuencia_respiratoria,
         pulso = EXCLUDED.pulso,
         mucosas = EXCLUDED.mucosas,
         llenado_capilar_seg = EXCLUDED.llenado_capilar_seg,
         glucemia_mg_dl = EXCLUDED.glucemia_mg_dl,
         presion_arterial = EXCLUDED.presion_arterial`,
      [
        consultaId,
        veterinarioId,
        datos.pesoKg ?? null,
        datos.temperaturaC ?? null,
        datos.frecuenciaCardiaca ?? null,
        datos.frecuenciaRespiratoria ?? null,
        datos.pulso ?? null,
        datos.mucosas ?? null,
        datos.llenadoCapilarSeg ?? null,
        datos.glucemiaMgDl ?? null,
        datos.presionArterial ?? null,
      ],
    );
    return (resultado.rowCount ?? 0) > 0;
  }

  async listar(
    db: Consultor,
    veterinarioId: string,
    filtros: { estado?: EstadoConsulta; limite: number; desplazamiento: number },
  ): Promise<{ items: ConsultaResumen[]; total: number }> {
    const estado = filtros.estado ?? null;
    const filas = await db.query<FilaConsulta>(
      `SELECT ${COLUMNAS}
         FROM v_consulta_detalle
        WHERE veterinario_id = $1 AND ($2::estado_consulta IS NULL OR estado = $2)
        ORDER BY cita_inicio DESC, id
        LIMIT $3 OFFSET $4`,
      [veterinarioId, estado, filtros.limite, filtros.desplazamiento],
    );
    const total = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM v_consulta_detalle
        WHERE veterinario_id = $1 AND ($2::estado_consulta IS NULL OR estado = $2)`,
      [veterinarioId, estado],
    );
    return { items: filas.rows.map(aResumen), total: total.rows[0]?.total ?? 0 };
  }

  /** Consultas de una mascota, solo cuando la mascota pertenece al tutor autenticado. */
  async listarDeMascotaDelTutor(
    db: Consultor,
    mascotaId: string,
    tutorId: string,
    filtros: { estado?: EstadoConsulta; limite: number; desplazamiento: number },
  ): Promise<{ items: ConsultaResumen[]; total: number }> {
    const estado = filtros.estado ?? null;
    const filas = await db.query<FilaConsulta>(
      `SELECT d.*
         FROM v_consulta_detalle d
         JOIN cita c ON c.id = d.cita_id
        WHERE d.mascota_id = $1
          AND c.tutor_id = $2
          AND ($3::estado_consulta IS NULL OR d.estado = $3)
        ORDER BY d.cita_inicio DESC, d.id
        LIMIT $4 OFFSET $5`,
      [mascotaId, tutorId, estado, filtros.limite, filtros.desplazamiento],
    );
    const total = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM v_consulta_detalle d
         JOIN cita c ON c.id = d.cita_id
        WHERE d.mascota_id = $1
          AND c.tutor_id = $2
          AND ($3::estado_consulta IS NULL OR d.estado = $3)`,
      [mascotaId, tutorId, estado],
    );
    return { items: filas.rows.map(aResumen), total: total.rows[0]?.total ?? 0 };
  }

  /** La consulta solo si es de este veterinario; null si no existe o es de otro. */
  async buscarDelVeterinario(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<ConsultaDetalle | null> {
    const r = await db.query<FilaConsulta>(
      `SELECT d.*, u.nombre AS cerrada_por_nombre
         FROM v_consulta_detalle d
         LEFT JOIN usuario u ON u.id = d.cerrada_por
        WHERE d.id = $1 AND d.veterinario_id = $2`,
      [consultaId, veterinarioId],
    );
    return r.rows[0] ? aDetalle(r.rows[0]) : null;
  }

  /** Detalle de una consulta de la mascota del tutor, o null si no corresponde a ambos. */
  async buscarDeMascotaDelTutor(
    db: Consultor,
    consultaId: string,
    mascotaId: string,
    tutorId: string,
  ): Promise<ConsultaDetalle | null> {
    const r = await db.query<FilaConsulta>(
      `SELECT d.*, u.nombre AS cerrada_por_nombre
         FROM v_consulta_detalle d
         JOIN cita c ON c.id = d.cita_id
         LEFT JOIN usuario u ON u.id = d.cerrada_por
        WHERE d.id = $1 AND d.mascota_id = $2 AND c.tutor_id = $3`,
      [consultaId, mascotaId, tutorId],
    );
    return r.rows[0] ? aDetalle(r.rows[0]) : null;
  }

  /** ¿La consulta existe y es de este veterinario? (tabla propia del módulo) */
  async esDelVeterinario(
    db: Consultor,
    consultaId: string,
    veterinarioId: string,
  ): Promise<boolean> {
    const r = await db.query<{ ok: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM consulta WHERE id = $1 AND veterinario_id = $2) AS ok',
      [consultaId, veterinarioId],
    );
    return Boolean(r.rows[0]?.ok);
  }
}
