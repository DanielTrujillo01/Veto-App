'use client';

/**
 * HU-037 a HU-042 · Espacio de la consulta para el veterinario responsable.
 *
 * API (todas bajo /veterinarios/me/consultas/:id, solo para el veterinario de la consulta):
 *   GET    /                      → ConsultaDetalle (anamnesis, signos y plan)
 *   PUT    /anamnesis             → signos clínicos (HU-038), solo con la consulta abierta
 *   PUT    /plan-clinico          → problemas, diagnóstico, tratamiento… (HU-039)
 *   GET    /fotos · POST /fotos   → fotos por URL HTTPS (HU-040)
 *   GET    /controles · POST · PUT /controles/:id · DELETE /controles/:id   (HU-041)
 *   PATCH  /cerrar                → cierre definitivo (HU-042)
 *   GET    /anotaciones · POST    → correcciones con autor y fecha después del cierre (HU-042)
 *
 * Diseño: la ficha del detalle de cita (clinic-profile, clinic-booking-card, detail-columns,
 * detail-panel, booking-form, detail-facts, booking-reason, status-timeline, workspace-modal).
 * Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  agregarFotoConsultaSchema,
  crearAnotacionConsultaSchema,
  registrarAnamnesisSchema,
  registrarPlanClinicoSchema,
  type AnotacionConsulta,
  type ConsultaDetalle,
  type ControlSeguimiento,
  type FotoConsulta,
} from '@veto/shared';
import { ConsultaDetalleVista } from '@/components/ConsultaDetalleVista';
import { FotoProducto } from '@/components/FotoProducto';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import {
  aIsoColombia,
  aValorLocal,
  CAMPOS_CONSULTA,
  CAMPOS_PLAN,
  ESTADO_CONSULTA,
  SIGNOS,
} from '@/lib/consultas';
import { erroresPorCampo } from '@/lib/errores';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';

type Datos = {
  consulta: ConsultaDetalle;
  fotos: FotoConsulta[];
  controles: ControlSeguimiento[];
  anotaciones: AnotacionConsulta[];
};

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'no-existe' }
  | { tipo: 'sin-sesion' }
  | ({ tipo: 'listo' } & Datos);

type Aviso = { tono: 'success' | 'error'; titulo: string; texto: string } | null;

const CAMPOS_CORREGIBLES = [
  ...CAMPOS_CONSULTA.map(({ etiqueta }) => etiqueta),
  ...SIGNOS.map(({ etiqueta }) => etiqueta),
  ...CAMPOS_PLAN.map(({ etiqueta }) => etiqueta),
];

const textoDe = (valor: string | number | null | undefined) =>
  valor === null || valor === undefined ? '' : String(valor);

function mensajeDe(causa: unknown, otro: string) {
  return causa instanceof ApiError ? causa.message : otro;
}

export function ConsultaClinica({ consultaId }: { consultaId: string }) {
  const base = `/veterinarios/me/consultas/${consultaId}`;
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [aviso, setAviso] = useState<Aviso>(null);

  const [signos, setSignos] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<Record<string, string>>({});
  const [urlFoto, setUrlFoto] = useState('');
  const [fechaControl, setFechaControl] = useState('');
  const [editandoControl, setEditandoControl] = useState<{ id: string; valor: string } | null>(
    null,
  );
  const [anotacion, setAnotacion] = useState({ campo: '', texto: '' });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState('');
  const [confirmarCierre, setConfirmarCierre] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [consulta, fotos, controles, anotaciones] = await Promise.all([
        api<ConsultaDetalle>(base),
        api<FotoConsulta[]>(`${base}/fotos`).catch(() => []),
        api<ControlSeguimiento[]>(`${base}/controles`).catch(() => []),
        api<AnotacionConsulta[]>(`${base}/anotaciones`).catch(() => []),
      ]);
      setSignos(
        Object.fromEntries(
          SIGNOS.map(({ campo }) => [campo, textoDe(consulta.signosClinicos?.[campo])]),
        ),
      );
      setPlan(
        Object.fromEntries(
          CAMPOS_PLAN.map(({ campo }) => [campo, textoDe(consulta.planClinico?.[campo])]),
        ),
      );
      setEstado({ tipo: 'listo', consulta, fotos, controles, anotaciones });
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401)
        return setEstado({ tipo: 'sin-sesion' });
      if (causa instanceof ApiError && [400, 403, 404].includes(causa.status)) {
        return setEstado({ tipo: 'no-existe' });
      }
      setEstado({ tipo: 'error' });
    }
  }, [base]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  /** Ejecuta una acción con su indicador de carga, aviso y recarga de la consulta. */
  async function ejecutar(clave: string, accion: () => Promise<void>, exito: [string, string]) {
    setOcupado(clave);
    setAviso(null);
    try {
      await accion();
      setErrores({});
      setAviso({ tono: 'success', titulo: exito[0], texto: exito[1] });
      await cargar();
    } catch (causa) {
      if (causa instanceof ApiError && Object.keys(causa.fieldErrors).length) {
        setErrores(causa.fieldErrors);
      }
      setAviso({
        tono: 'error',
        titulo: 'No se pudo guardar',
        texto: mensajeDe(causa, 'Revisa la conexión e inténtalo de nuevo.'),
      });
      if (causa instanceof ApiError && causa.status === 409) await cargar();
    } finally {
      setOcupado('');
    }
  }

  function guardarSignos(evento: FormEvent) {
    evento.preventDefault();
    const cuerpo = Object.fromEntries(
      SIGNOS.map(({ campo, tipo }) => {
        const valor = (signos[campo] ?? '').trim().replace(',', '.');
        if (!valor) return [campo, null];
        return [campo, tipo === 'texto' ? valor : Number(valor)];
      }),
    );
    const validado = registrarAnamnesisSchema.safeParse(cuerpo);
    if (!validado.success) return setErrores(erroresPorCampo(validado.error));
    void ejecutar(
      'signos',
      () => api(`${base}/anamnesis`, { method: 'PUT', body: JSON.stringify(validado.data) }),
      ['Signos clínicos guardados', 'Quedaron vinculados a esta consulta.'],
    );
  }

  function guardarPlan(evento: FormEvent) {
    evento.preventDefault();
    const cuerpo = Object.fromEntries(
      CAMPOS_PLAN.map(({ campo, obligatorio }) => {
        const valor = (plan[campo] ?? '').trim();
        return [campo, obligatorio ? valor : valor || null];
      }),
    );
    const validado = registrarPlanClinicoSchema.safeParse(cuerpo);
    if (!validado.success) return setErrores(erroresPorCampo(validado.error));
    void ejecutar(
      'plan',
      () => api(`${base}/plan-clinico`, { method: 'PUT', body: JSON.stringify(validado.data) }),
      ['Plan clínico guardado', 'El diagnóstico y el tratamiento quedaron en la consulta.'],
    );
  }

  function agregarFoto(evento: FormEvent) {
    evento.preventDefault();
    const validado = agregarFotoConsultaSchema.safeParse({ url: urlFoto.trim() });
    if (!validado.success) return setErrores({ url: erroresPorCampo(validado.error).url ?? '' });
    void ejecutar(
      'foto',
      async () => {
        await api(`${base}/fotos`, { method: 'POST', body: JSON.stringify(validado.data) });
        setUrlFoto('');
      },
      ['Foto agregada', 'Solo la ven el equipo autorizado y el tutor de la mascota.'],
    );
  }

  function validarFechaControl(valor: string): string | null {
    if (!valor) return 'Elige la fecha y la hora del control.';
    if (Date.parse(aIsoColombia(valor)) <= Date.now()) return 'El control debe ser en el futuro.';
    return null;
  }

  function programarControl(evento: FormEvent) {
    evento.preventDefault();
    const error = validarFechaControl(fechaControl);
    if (error) return setErrores({ fechaControl: error });
    void ejecutar(
      'control',
      async () => {
        await api(`${base}/controles`, {
          method: 'POST',
          body: JSON.stringify({ fechaControl: aIsoColombia(fechaControl) }),
        });
        setFechaControl('');
      },
      ['Control programado', 'Ese horario queda reservado en tu agenda.'],
    );
  }

  function moverControl(control: ControlSeguimiento, valor: string) {
    const error = validarFechaControl(valor);
    if (error) return setErrores({ [`control-${control.id}`]: error });
    void ejecutar(
      `control-${control.id}`,
      async () => {
        await api(`${base}/controles/${control.id}`, {
          method: 'PUT',
          body: JSON.stringify({ fechaControl: aIsoColombia(valor) }),
        });
        setEditandoControl(null);
      },
      ['Control reprogramado', 'Actualizamos la fecha del control.'],
    );
  }

  function cancelarControl(control: ControlSeguimiento) {
    void ejecutar(
      `control-${control.id}`,
      () => api(`${base}/controles/${control.id}`, { method: 'DELETE' }),
      ['Control cancelado', 'El horario quedó libre en tu agenda.'],
    );
  }

  function cerrar() {
    void ejecutar(
      'cerrar',
      async () => {
        await api(`${base}/cerrar`, { method: 'PATCH' });
        setConfirmarCierre(false);
      },
      [
        'Consulta cerrada',
        'Ya no se puede editar. Si algo cambia, registra una corrección con tu nombre y la fecha.',
      ],
    );
  }

  function anotar(evento: FormEvent) {
    evento.preventDefault();
    const validado = crearAnotacionConsultaSchema.safeParse(anotacion);
    if (!validado.success) return setErrores(erroresPorCampo(validado.error));
    void ejecutar(
      'anotacion',
      async () => {
        await api(`${base}/anotaciones`, { method: 'POST', body: JSON.stringify(validado.data) });
        setAnotacion({ campo: '', texto: '' });
      },
      ['Corrección registrada', 'Quedó en el historial con tu nombre y la fecha.'],
    );
  }

  if (estado.tipo === 'cargando') {
    return (
      <div className="clinic-profile" aria-busy="true" aria-label="Cargando consulta">
        <span className="skeleton service-card-skeleton" />
        <span className="skeleton service-card-skeleton" />
      </div>
    );
  }
  if (estado.tipo === 'sin-sesion') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="info" title="Inicia sesión para ver la consulta">
          <Link
            className="text-action"
            href={`/ingresar?returnTo=${encodeURIComponent(`/consultas/${consultaId}`)}`}
          >
            Ingresar
          </Link>
        </AlertBox>
      </div>
    );
  }
  if (estado.tipo === 'no-existe') {
    return (
      <div className="clinic-profile">
        <div className="empty-state catalog-empty">
          <h1>No encontramos esta consulta</h1>
          <p>No existe o la atendió otro profesional.</p>
          <Link className="veto-button veto-button--primary" href="/panel/veterinario">
            Ir a mi panel
          </Link>
        </div>
      </div>
    );
  }
  if (estado.tipo === 'error') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="error" title="No pudimos cargar la consulta">
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      </div>
    );
  }

  const { consulta, fotos, controles, anotaciones } = estado;
  const abierta = consulta.estado === 'ABIERTA';
  const estadoConsulta = ESTADO_CONSULTA[consulta.estado];

  return (
    <div className="clinic-profile">
      <Link className="text-action" href={`/citas/${consulta.citaId}`}>
        ← Volver a la cita
      </Link>
      {aviso && (
        <AlertBox title={aviso.titulo} tone={aviso.tono}>
          {aviso.texto}
        </AlertBox>
      )}

      <div className="clinic-profile__hero">
        <div className="clinic-profile__copy">
          <StatusBadge tone={estadoConsulta.tono}>
            Consulta {estadoConsulta.texto.toLowerCase()}
          </StatusBadge>
          <h1>
            {consulta.mascota.nombre} · {consulta.servicio}
          </h1>
          <p>
            {consulta.mascota.especie} · {fechaLarga(consulta.fecha)} a las{' '}
            {horaEnColombia(consulta.fecha)}
          </p>
        </div>
        <aside aria-label="Estado de la consulta" className="clinic-booking-card">
          <span className="eyebrow eyebrow--dark">REGISTRO DE CONSULTA</span>
          <strong>{estadoConsulta.texto}</strong>
          {abierta ? (
            <>
              <p>Completa los signos y el plan; al cerrar, el registro queda bloqueado.</p>
              <VetoButton onClick={() => setConfirmarCierre(true)} variant="primary">
                Cerrar consulta
              </VetoButton>
            </>
          ) : (
            <p>
              Cerrada el {consulta.cerradaEn ? fechaLarga(consulta.cerradaEn) : '—'}
              {consulta.cerradaEn ? ` a las ${horaEnColombia(consulta.cerradaEn)}` : ''}
              {consulta.cerradaPorNombre ? ` por ${consulta.cerradaPorNombre}` : ''}
            </p>
          )}
        </aside>
      </div>

      <div className="detail-columns">
        <div className="detail-side">
          <section aria-labelledby="consulta-anamnesis" className="detail-panel">
            <h2 id="consulta-anamnesis">Anamnesis</h2>
            <ConsultaDetalleVista consulta={consulta} secciones={['anamnesis']} />
          </section>

          <section aria-labelledby="consulta-signos" className="detail-panel">
            <h2 id="consulta-signos">Signos clínicos</h2>
            {abierta ? (
              <form className="booking-form" noValidate onSubmit={guardarSignos}>
                <p className="field__hint">
                  Todos son opcionales. Glucemia y presión arterial se registran como referencia.
                </p>
                <div className="choice-row">
                  {SIGNOS.map(({ campo, etiqueta, unidad, tipo, referencia, pista }) => (
                    <label className="field" key={campo}>
                      <span>
                        {etiqueta}
                        {unidad ? ` (${unidad})` : ''}
                        {referencia ? ' · referencia' : ''}
                      </span>
                      <input
                        className={`control${errores[campo] ? ' control--error' : ''}`}
                        inputMode={
                          tipo === 'texto' ? 'text' : tipo === 'entero' ? 'numeric' : 'decimal'
                        }
                        maxLength={tipo === 'texto' ? 120 : 10}
                        onChange={(e) => setSignos({ ...signos, [campo]: e.target.value })}
                        placeholder={pista}
                        value={signos[campo] ?? ''}
                      />
                      {errores[campo] && <small className="field-error">{errores[campo]}</small>}
                    </label>
                  ))}
                </div>
                <div className="form-actions form-actions--left">
                  <VetoButton loading={ocupado === 'signos'} type="submit">
                    Guardar signos
                  </VetoButton>
                </div>
              </form>
            ) : (
              <ConsultaDetalleVista consulta={consulta} secciones={['signos']} />
            )}
          </section>

          <section aria-labelledby="consulta-plan" className="detail-panel">
            <h2 id="consulta-plan">Plan clínico</h2>
            {abierta ? (
              <form className="booking-form" noValidate onSubmit={guardarPlan}>
                {CAMPOS_PLAN.map(({ campo, etiqueta, obligatorio }) => (
                  <label className="field" key={campo}>
                    <span>
                      {etiqueta} {obligatorio ? '*' : '(opcional)'}
                    </span>
                    <textarea
                      className={`control textarea${errores[campo] ? ' control--error' : ''}`}
                      maxLength={4000}
                      onChange={(e) => setPlan({ ...plan, [campo]: e.target.value })}
                      rows={campo === 'listaProblemas' || campo === 'tratamiento' ? 3 : 2}
                      value={plan[campo] ?? ''}
                    />
                    {errores[campo] && <small className="field-error">{errores[campo]}</small>}
                  </label>
                ))}
                <div className="form-actions form-actions--left">
                  <VetoButton loading={ocupado === 'plan'} type="submit">
                    Guardar plan clínico
                  </VetoButton>
                </div>
              </form>
            ) : (
              <ConsultaDetalleVista consulta={consulta} secciones={['plan']} />
            )}
          </section>

          <section aria-labelledby="consulta-fotos" className="detail-panel">
            <h2 id="consulta-fotos">Fotos y anexos</h2>
            {fotos.length === 0 ? (
              <p className="field__hint">Aún no hay fotos en esta consulta (son opcionales).</p>
            ) : (
              <div className="entity-actions">
                {fotos.map((foto, indice) => (
                  <a href={foto.url} key={foto.id} rel="noopener noreferrer" target="_blank">
                    <FotoProducto nombre={`Foto ${indice + 1}`} url={foto.url} />
                    <span className="sr-only">Abrir foto {indice + 1}</span>
                  </a>
                ))}
              </div>
            )}
            {abierta && (
              <form className="booking-form" noValidate onSubmit={agregarFoto}>
                <label className="field">
                  <span>Enlace HTTPS de la foto</span>
                  <input
                    className={`control${errores.url ? ' control--error' : ''}`}
                    inputMode="url"
                    maxLength={2048}
                    onChange={(e) => setUrlFoto(e.target.value)}
                    placeholder="https://…"
                    type="url"
                    value={urlFoto}
                  />
                  <small className="field__hint">
                    Solo imágenes por enlace seguro (https). No se publican: las ven el equipo y el
                    tutor.
                  </small>
                  {errores.url && <small className="field-error">{errores.url}</small>}
                </label>
                <div className="form-actions form-actions--left">
                  <VetoButton loading={ocupado === 'foto'} type="submit" variant="secondary">
                    Agregar foto
                  </VetoButton>
                </div>
              </form>
            )}
          </section>
        </div>

        <div className="detail-side">
          <section aria-labelledby="consulta-controles" className="detail-panel">
            <h2 id="consulta-controles">Controles de seguimiento</h2>
            {controles.length === 0 ? (
              <p className="field__hint">No hay controles programados.</p>
            ) : (
              <ol className="status-timeline">
                {controles.map((control) => {
                  const clave = `control-${control.id}`;
                  const pasado = Date.parse(control.fechaControl) <= Date.now();
                  return (
                    <li key={control.id}>
                      <StatusBadge tone={pasado ? 'neutral' : 'info'}>
                        {pasado ? 'Realizado' : 'Programado'}
                      </StatusBadge>
                      <span>
                        {fechaLarga(control.fechaControl)} · {horaEnColombia(control.fechaControl)}
                      </span>
                      {!pasado &&
                        abierta &&
                        (editandoControl?.id === control.id ? (
                          <span className="entity-actions">
                            <input
                              aria-label="Nueva fecha del control"
                              className="control"
                              onChange={(e) =>
                                setEditandoControl({ id: control.id, valor: e.target.value })
                              }
                              type="datetime-local"
                              value={editandoControl.valor}
                            />
                            <VetoButton
                              loading={ocupado === clave}
                              onClick={() => moverControl(control, editandoControl.valor)}
                            >
                              Guardar
                            </VetoButton>
                            <button
                              className="text-action"
                              onClick={() => setEditandoControl(null)}
                              type="button"
                            >
                              Cancelar
                            </button>
                          </span>
                        ) : (
                          <span className="entity-actions">
                            <button
                              className="text-action"
                              onClick={() =>
                                setEditandoControl({
                                  id: control.id,
                                  valor: aValorLocal(control.fechaControl),
                                })
                              }
                              type="button"
                            >
                              Cambiar fecha
                            </button>
                            <button
                              className="text-action"
                              disabled={ocupado === clave}
                              onClick={() => cancelarControl(control)}
                              type="button"
                            >
                              Cancelar control
                            </button>
                          </span>
                        ))}
                      {errores[clave] && <small className="field-error">{errores[clave]}</small>}
                    </li>
                  );
                })}
              </ol>
            )}
            {!abierta ? (
              <p className="field__hint">
                La consulta está cerrada: sus controles ya no se pueden programar, mover ni
                cancelar.
              </p>
            ) : (
              <form className="booking-form" noValidate onSubmit={programarControl}>
                <label className="field">
                  <span>Nuevo control (hora de Colombia)</span>
                  <input
                    className={`control${errores.fechaControl ? ' control--error' : ''}`}
                    min={aValorLocal(new Date().toISOString())}
                    onChange={(e) => setFechaControl(e.target.value)}
                    type="datetime-local"
                    value={fechaControl}
                  />
                  <small className="field__hint">
                    Dura una hora y bloquea ese espacio en tu agenda.
                  </small>
                  {errores.fechaControl && (
                    <small className="field-error">{errores.fechaControl}</small>
                  )}
                </label>
                <div className="form-actions form-actions--left">
                  <VetoButton loading={ocupado === 'control'} type="submit" variant="secondary">
                    Programar control
                  </VetoButton>
                </div>
              </form>
            )}
          </section>

          {!abierta && (
            <section aria-labelledby="consulta-anotaciones" className="detail-panel">
              <h2 id="consulta-anotaciones">Correcciones</h2>
              <p className="field__hint">
                La consulta está cerrada. Cada corrección queda como una anotación nueva con autor y
                fecha; el registro original no cambia.
              </p>
              {anotaciones.length > 0 && (
                <ol className="status-timeline">
                  {anotaciones.map((nota) => (
                    <li key={nota.id}>
                      <StatusBadge tone="info">{nota.campo}</StatusBadge>
                      <span>
                        {nota.autorNombre} · {fechaLarga(nota.creadoEn)} ·{' '}
                        {horaEnColombia(nota.creadoEn)}
                      </span>
                      <small>{nota.texto}</small>
                    </li>
                  ))}
                </ol>
              )}
              <form className="booking-form" noValidate onSubmit={anotar}>
                <label className="field">
                  <span>Campo que corriges *</span>
                  <select
                    className={`control${errores.campo ? ' control--error' : ''}`}
                    onChange={(e) => setAnotacion({ ...anotacion, campo: e.target.value })}
                    value={anotacion.campo}
                  >
                    <option value="">Elige un campo</option>
                    {CAMPOS_CORREGIBLES.map((campo) => (
                      <option key={campo}>{campo}</option>
                    ))}
                  </select>
                  {errores.campo && <small className="field-error">{errores.campo}</small>}
                </label>
                <label className="field">
                  <span>Corrección *</span>
                  <textarea
                    className={`control textarea${errores.texto ? ' control--error' : ''}`}
                    maxLength={4000}
                    onChange={(e) => setAnotacion({ ...anotacion, texto: e.target.value })}
                    rows={3}
                    value={anotacion.texto}
                  />
                  {errores.texto && <small className="field-error">{errores.texto}</small>}
                </label>
                <div className="form-actions form-actions--left">
                  <VetoButton loading={ocupado === 'anotacion'} type="submit">
                    Registrar corrección
                  </VetoButton>
                </div>
              </form>
            </section>
          )}
        </div>
      </div>

      {confirmarCierre && (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="cerrar-consulta-titulo"
            aria-modal="true"
            className="workspace-modal workspace-modal--small"
            role="alertdialog"
          >
            <p className="eyebrow eyebrow--dark">CIERRE DEFINITIVO</p>
            <h2 id="cerrar-consulta-titulo">¿Cerrar la consulta de {consulta.mascota.nombre}?</h2>
            <p>
              El registro queda bloqueado con tu nombre y la fecha. Después solo podrás agregar
              correcciones como anotaciones nuevas.
            </p>
            <div className="form-actions">
              <VetoButton onClick={() => setConfirmarCierre(false)} variant="secondary">
                Volver
              </VetoButton>
              <VetoButton loading={ocupado === 'cerrar'} onClick={cerrar}>
                Cerrar consulta
              </VetoButton>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
