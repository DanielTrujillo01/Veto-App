'use client';

/**
 * HU-017 (con la anamnesis de HU-037) · Registro clínico de la cita.
 *
 * Lo ven el administrador del aliado y sus veterinarios en el detalle de la cita. API que consume
 * (documentada en apps/api/src/modules/README.md, sección HU-017):
 *   GET   /citas/:citaId/registro-clinico          → registro | null, permisos y veterinarios
 *   POST  /citas/:citaId/registro-clinico          → generar (201; 200 si ya existía)
 *   PUT   /citas/:citaId/registro-clinico          → editar mientras está abierto
 *   PATCH /citas/:citaId/registro-clinico/cerrar   → cerrar (ya no se modifica)
 *
 * Diseño: detail-panel, booking-form, booking-reason, detail-facts, workspace-modal, AlertBox,
 * StatusBadge y VetoButton (las mismas piezas de "Cerrar la cita"). Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CAMPOS_ANAMNESIS,
  MAX_TEXTO_CLINICO,
  guardarRegistroClinicoSchema,
  type CampoAnamnesis,
  type RegistroClinico,
  type RegistroClinicoDeCita,
} from '@veto/shared';
import { Contador } from '@/components/Contador';
import { RegistroClinicoDetalle } from '@/components/RegistroClinicoDetalle';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { erroresPorCampo } from '@/lib/errores';

type Formulario = Record<CampoAnamnesis, string> & { veterinarioId: string };

const PISTAS: Partial<Record<CampoAnamnesis, string>> = {
  motivoConsulta: 'Por qué consulta hoy, en palabras del profesional.',
  descripcionPropietario: 'Síntomas, tiempo de evolución y lo que observó el tutor.',
  condicionCorporal: 'Ej. 3/5, ideal.',
};

function formularioDe(registro: RegistroClinico | null, sugerido: string | null): Formulario {
  return {
    veterinarioId: registro?.responsable.id ?? sugerido ?? '',
    motivoConsulta: registro?.motivoConsulta ?? '',
    descripcionPropietario: registro?.descripcionPropietario ?? '',
    estadoMental: registro?.estadoMental ?? '',
    condicionCorporal: registro?.condicionCorporal ?? '',
    comportamiento: registro?.comportamiento ?? '',
    estadoGeneral: registro?.estadoGeneral ?? '',
  };
}

export function RegistroClinicoCita({
  citaId,
  mascota,
}: {
  citaId: string;
  mascota: { id: string; nombre: string };
}) {
  const [datos, setDatos] = useState<RegistroClinicoDeCita | null>(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [editando, setEditando] = useState(false);
  const [formulario, setFormulario] = useState<Formulario>(formularioDe(null, null));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGuardar, setErrorGuardar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [confirmarCierre, setConfirmarCierre] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    setErrorCarga(false);
    try {
      const respuesta = await api<RegistroClinicoDeCita>(`/citas/${citaId}/registro-clinico`);
      setDatos(respuesta);
      setFormulario(formularioDe(respuesta.registro, respuesta.veterinarioSugeridoId));
    } catch {
      setErrorCarga(true);
    }
  }, [citaId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!datos) return;
    setErrorGuardar('');
    setAviso('');
    const cuerpo = {
      ...Object.fromEntries(CAMPOS_ANAMNESIS.map(({ campo }) => [campo, formulario[campo]])),
      veterinarioId: datos.permisos.elegirResponsable
        ? formulario.veterinarioId || undefined
        : undefined,
    };
    const validacion = guardarRegistroClinicoSchema.safeParse(cuerpo);
    if (!validacion.success) {
      setErrores(erroresPorCampo(validacion.error));
      return;
    }
    if (datos.permisos.elegirResponsable && !formulario.veterinarioId) {
      setErrores({ veterinarioId: 'Elige al veterinario responsable' });
      return;
    }
    setErrores({});
    setGuardando(true);
    try {
      await api<RegistroClinico>(`/citas/${citaId}/registro-clinico`, {
        method: datos.registro ? 'PUT' : 'POST',
        body: JSON.stringify(cuerpo),
      });
      setAviso(datos.registro ? 'Registro clínico actualizado.' : 'Registro clínico generado.');
      setEditando(false);
      await cargar();
    } catch (causa) {
      if (causa instanceof ApiError && Object.keys(causa.fieldErrors).length) {
        setErrores(causa.fieldErrors);
      } else {
        setErrorGuardar(
          causa instanceof ApiError ? causa.message : 'No pudimos guardar. No se cambió nada.',
        );
      }
    } finally {
      setGuardando(false);
    }
  }

  async function cerrar() {
    setGuardando(true);
    setErrorGuardar('');
    try {
      await api<RegistroClinico>(`/citas/${citaId}/registro-clinico/cerrar`, { method: 'PATCH' });
      setConfirmarCierre(false);
      setAviso('Registro clínico cerrado. El tutor ya puede verlo en el historial de su mascota.');
      await cargar();
    } catch (causa) {
      setConfirmarCierre(false);
      setErrorGuardar(causa instanceof ApiError ? causa.message : 'No pudimos cerrar el registro.');
    } finally {
      setGuardando(false);
    }
  }

  const enlaceHistoria = (
    <Link className="text-action" href={`/historia-clinica/${mascota.id}`}>
      Ver historia clínica de {mascota.nombre} →
    </Link>
  );

  let contenido;
  if (errorCarga) {
    contenido = (
      <AlertBox tone="error" title="No pudimos cargar el registro clínico">
        <VetoButton onClick={() => void cargar()} variant="secondary">
          Reintentar
        </VetoButton>
      </AlertBox>
    );
  } else if (!datos) {
    contenido = <span className="skeleton pet-skeleton-line" aria-label="Cargando" />;
  } else if (!datos.registro && !datos.permisos.crear) {
    contenido = (
      <AlertBox tone="info" title="Aún no se puede generar">
        {datos.motivoNoCrear}
      </AlertBox>
    );
  } else if (datos.registro && !editando) {
    contenido = (
      <>
        <RegistroClinicoDetalle registro={datos.registro} />
        {datos.permisos.editar && (
          <div className="form-actions">
            <VetoButton onClick={() => setEditando(true)} variant="secondary">
              Editar
            </VetoButton>
            <VetoButton onClick={() => setConfirmarCierre(true)}>Cerrar registro</VetoButton>
          </div>
        )}
      </>
    );
  } else {
    contenido = (
      <form className="booking-form" noValidate onSubmit={guardar}>
        {datos.permisos.elegirResponsable && (
          <label className="field">
            <span>Veterinario responsable</span>
            <select
              className={`control${errores.veterinarioId ? ' control--error' : ''}`}
              onChange={(e) => setFormulario({ ...formulario, veterinarioId: e.target.value })}
              value={formulario.veterinarioId}
            >
              <option value="">Elige al veterinario</option>
              {datos.veterinarios.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
            </select>
            {errores.veterinarioId && (
              <small className="field-error">{errores.veterinarioId}</small>
            )}
          </label>
        )}
        {CAMPOS_ANAMNESIS.map(({ campo, etiqueta }) => (
          <label className="field" key={campo}>
            <span>
              {etiqueta}
              {campo === 'motivoConsulta' ? '' : ' (opcional)'}
            </span>
            <textarea
              aria-describedby={`${campo}-contador`}
              className={`control textarea${errores[campo] ? ' control--error' : ''}`}
              maxLength={MAX_TEXTO_CLINICO}
              onChange={(e) => setFormulario({ ...formulario, [campo]: e.target.value })}
              placeholder={PISTAS[campo]}
              rows={campo === 'motivoConsulta' || campo === 'descripcionPropietario' ? 3 : 2}
              value={formulario[campo]}
            />
            <Contador
              id={`${campo}-contador`}
              maximo={MAX_TEXTO_CLINICO}
              texto={formulario[campo]}
            />
            {errores[campo] && <small className="field-error">{errores[campo]}</small>}
          </label>
        ))}
        {errorGuardar && (
          <AlertBox tone="error" title="No se guardó el registro">
            {errorGuardar}
          </AlertBox>
        )}
        <div className="form-actions">
          {datos.registro && (
            <VetoButton
              onClick={() => {
                setEditando(false);
                setErrores({});
                setFormulario(formularioDe(datos.registro, datos.veterinarioSugeridoId));
              }}
              variant="secondary"
            >
              Cancelar
            </VetoButton>
          )}
          <VetoButton loading={guardando} type="submit">
            {datos.registro ? 'Guardar cambios' : 'Generar registro clínico'}
          </VetoButton>
        </div>
      </form>
    );
  }

  return (
    <section aria-labelledby="cita-registro-clinico" className="detail-panel">
      <div className="detail-panel__head">
        <h2 id="cita-registro-clinico">Registro clínico</h2>
        {enlaceHistoria}
      </div>
      {aviso && (
        <AlertBox tone="success" title="Cambio guardado">
          {aviso}
        </AlertBox>
      )}
      {errorGuardar && !editando && datos?.registro && (
        <AlertBox tone="error" title="No se completó la acción">
          {errorGuardar}
        </AlertBox>
      )}
      {contenido}

      {confirmarCierre && (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="cerrar-registro-titulo"
            aria-modal="true"
            className="workspace-modal workspace-modal--small"
            role="alertdialog"
          >
            <p className="eyebrow eyebrow--dark">CONFIRMA EL CIERRE</p>
            <h2 id="cerrar-registro-titulo">¿Cerrar el registro clínico?</h2>
            <p>
              Ya no se podrá modificar y el tutor podrá verlo en el historial de {mascota.nombre}.
              El responsable queda registrado.
            </p>
            <div className="form-actions">
              <VetoButton onClick={() => setConfirmarCierre(false)} variant="secondary">
                Seguir editando
              </VetoButton>
              <VetoButton loading={guardando} onClick={() => void cerrar()}>
                Cerrar registro
              </VetoButton>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
