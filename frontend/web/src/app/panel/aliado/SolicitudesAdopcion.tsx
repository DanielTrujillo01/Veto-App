'use client';

/**
 * HU-093 · HU-094 · Solicitudes recibidas para una mascota de la fundación.
 *
 * API:
 *   GET   /adopciones/mis-publicaciones/:mascotaId/solicitudes        → SolicitudAdopcionFundacion[]
 *   GET   /adopciones/mis-publicaciones/solicitudes/:solicitudId      → SolicitudAdopcionDetalleFundacion
 *   PATCH /adopciones/mis-publicaciones/solicitudes/:solicitudId/decision
 *         { estado?, calificacion? (1–5), motivo? } — el motivo es obligatorio al rechazar o cancelar.
 *
 * Diseño: workspace-card, entity-row, workspace-modal, detail-panel, detail-facts y choice-card,
 * las mismas piezas del panel. Sin CSS nuevo.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  decisionSolicitudAdopcionSchema,
  ESTADOS_SOLICITUD,
  type EstadoSolicitud,
  type MascotaAdopcion,
  type SolicitudAdopcionDetalleFundacion,
  type SolicitudAdopcionFundacion,
} from '@veto/shared';
import {
  AlertBox,
  formatearCelular,
  StatusBadge,
  VetoButton,
} from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ACCIONES_SOLICITUD, ESTADO_SOLICITUD, siNo } from '@/lib/adopcion';
import { erroresPorCampo } from '@/lib/errores';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';

const MOTIVO_MAX = 2000;

export function SolicitudesAdopcion({
  mascota,
  onVolver,
}: {
  mascota: MascotaAdopcion;
  onVolver: () => void;
}) {
  const [solicitudes, setSolicitudes] = useState<SolicitudAdopcionFundacion[]>([]);
  const [filtro, setFiltro] = useState<EstadoSolicitud | ''>('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [aviso, setAviso] = useState<{ tono: 'success' | 'error'; texto: string } | null>(null);

  const [detalle, setDetalle] = useState<SolicitudAdopcionDetalleFundacion | null>(null);
  const [abriendo, setAbriendo] = useState('');
  const [calificacion, setCalificacion] = useState<number | null>(null);
  const [nuevoEstado, setNuevoEstado] = useState<EstadoSolicitud | ''>('');
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      setSolicitudes(
        await api<SolicitudAdopcionFundacion[]>(
          `/adopciones/mis-publicaciones/${mascota.id}/solicitudes`,
        ),
      );
    } catch (causa) {
      setErrorCarga(
        causa instanceof ApiError ? causa.message : 'No pudimos cargar las solicitudes.',
      );
    } finally {
      setCargando(false);
    }
  }, [mascota.id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function abrir(solicitudId: string) {
    setAbriendo(solicitudId);
    setAviso(null);
    try {
      const datos = await api<SolicitudAdopcionDetalleFundacion>(
        `/adopciones/mis-publicaciones/solicitudes/${solicitudId}`,
      );
      setDetalle(datos);
      setCalificacion(datos.calificacion);
      setNuevoEstado('');
      setMotivo('');
      setErrores({});
    } catch (causa) {
      setAviso({
        tono: 'error',
        texto: causa instanceof ApiError ? causa.message : 'No pudimos abrir la solicitud.',
      });
    } finally {
      setAbriendo('');
    }
  }

  async function guardar() {
    if (!detalle) return;
    const cuerpo = {
      ...(nuevoEstado ? { estado: nuevoEstado } : {}),
      ...(calificacion !== null && calificacion !== detalle.calificacion ? { calificacion } : {}),
      ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
    };
    const validado = decisionSolicitudAdopcionSchema.safeParse(cuerpo);
    if (!validado.success) {
      const porCampo = erroresPorCampo(validado.error);
      setErrores({ ...porCampo, general: porCampo[''] ?? '' });
      return;
    }
    setGuardando(true);
    setErrores({});
    try {
      await api(`/adopciones/mis-publicaciones/solicitudes/${detalle.id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify(validado.data),
      });
      setAviso({
        tono: 'success',
        texto: nuevoEstado
          ? `La solicitud quedó en "${ESTADO_SOLICITUD[nuevoEstado].texto}". El tutor ya puede ver el cambio.`
          : 'Guardamos la calificación de la solicitud.',
      });
      setDetalle(null);
      await cargar();
    } catch (causa) {
      setErrores({
        ...(causa instanceof ApiError ? causa.fieldErrors : {}),
        general: causa instanceof ApiError ? causa.message : 'No pudimos guardar la revisión.',
      });
    } finally {
      setGuardando(false);
    }
  }

  const visibles = filtro ? solicitudes.filter((s) => s.estado === filtro) : solicitudes;
  const acciones = detalle ? ACCIONES_SOLICITUD[detalle.estado] : [];
  const pideMotivo = acciones.find((a) => a.a === nuevoEstado)?.motivo ?? false;
  const calificable = detalle ? ACCIONES_SOLICITUD[detalle.estado].length > 0 : false;

  return (
    <section className="workspace-card">
      <div className="workspace-card__title-row">
        <div>
          <button className="text-action" onClick={onVolver} type="button">
            ← Mascotas en adopción
          </button>
          <h2>Solicitudes para {mascota.nombre}</h2>
          <p className="workspace-card__intro">
            Revisa el formulario de cada adoptante, califícalo y decide con un motivo claro.
          </p>
        </div>
        <VetoButton loading={cargando} onClick={() => void cargar()} variant="secondary">
          Actualizar
        </VetoButton>
      </div>

      {aviso && (
        <AlertBox
          tone={aviso.tono}
          title={aviso.tono === 'success' ? 'Revisión guardada' : 'No se pudo completar'}
        >
          {aviso.texto}
        </AlertBox>
      )}

      <nav aria-label="Filtrar solicitudes por estado" className="search-result-tags">
        {(['', ...ESTADOS_SOLICITUD] as const).map((valor) => (
          <button
            aria-pressed={filtro === valor}
            className={filtro === valor ? 'is-active' : ''}
            key={valor || 'todas'}
            onClick={() => setFiltro(valor)}
            type="button"
          >
            {valor ? ESTADO_SOLICITUD[valor].texto : 'Todas'}
          </button>
        ))}
      </nav>

      {cargando ? (
        <div className="workspace-loading" aria-label="Cargando solicitudes" aria-live="polite">
          <span className="skeleton pet-skeleton-line" />
          <span className="skeleton pet-skeleton-line" />
        </div>
      ) : errorCarga ? (
        <AlertBox tone="error" title={errorCarga}>
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : visibles.length === 0 ? (
        <div className="empty-state empty-state--compact">
          <span className="empty-state__illustration" aria-hidden="true">
            ♡
          </span>
          <h3>
            {filtro
              ? `No hay solicitudes en estado “${ESTADO_SOLICITUD[filtro].texto}”`
              : `${mascota.nombre} aún no recibe solicitudes`}
          </h3>
          <p>Cuando un tutor envíe su formulario lo verás aquí.</p>
        </div>
      ) : (
        <div className="entity-list">
          {visibles.map((solicitud) => (
            <article className="entity-row" key={solicitud.id}>
              <div>
                <h3>{solicitud.datosPersonales.nombreCompleto}</h3>
                <p>
                  {solicitud.hogar.tipoVivienda} · {solicitud.hogar.personasEnCasa}{' '}
                  {solicitud.hogar.personasEnCasa === 1 ? 'persona' : 'personas'} ·{' '}
                  {solicitud.experiencia.haTenidoMascotasAntes
                    ? 'con experiencia'
                    : 'primera mascota'}
                </p>
                <small>
                  Recibida el {fechaLarga(solicitud.creadoEn)} ·{' '}
                  {horaEnColombia(solicitud.creadoEn)}
                </small>
              </div>
              <StatusBadge tone={ESTADO_SOLICITUD[solicitud.estado].tono}>
                {ESTADO_SOLICITUD[solicitud.estado].texto}
              </StatusBadge>
              <div className="entity-actions">
                <button
                  className="text-action"
                  disabled={abriendo === solicitud.id}
                  onClick={() => void abrir(solicitud.id)}
                  type="button"
                >
                  {abriendo === solicitud.id ? 'Abriendo…' : 'Revisar'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {detalle && (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="solicitud-detalle-titulo"
            aria-modal="true"
            className="workspace-modal"
            onKeyDown={(evento) => {
              if (evento.key === 'Escape') setDetalle(null);
            }}
            role="dialog"
          >
            <p className="eyebrow eyebrow--dark">
              SOLICITUD · {fechaLarga(detalle.creadoEn).toUpperCase()}
            </p>
            <h2 id="solicitud-detalle-titulo">{detalle.datosPersonales.nombreCompleto}</h2>
            <p>
              <StatusBadge tone={ESTADO_SOLICITUD[detalle.estado].tono}>
                {ESTADO_SOLICITUD[detalle.estado].texto}
              </StatusBadge>
            </p>

            <section className="detail-panel" aria-label="Datos personales">
              <h3>Datos personales</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Celular</dt>
                  <dd>+57 {formatearCelular(detalle.datosPersonales.telefono)}</dd>
                </div>
                <div>
                  <dt>Cédula</dt>
                  <dd>{detalle.datosPersonales.cedula}</dd>
                </div>
                <div>
                  <dt>Dirección</dt>
                  <dd>{detalle.datosPersonales.direccion}</dd>
                </div>
              </dl>
            </section>
            <section className="detail-panel" aria-label="Hogar">
              <h3>Hogar</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Vivienda</dt>
                  <dd>
                    {detalle.hogar.tipoVivienda} · {detalle.hogar.esPropia ? 'propia' : 'arrendada'}
                  </dd>
                </div>
                <div>
                  <dt>Permite mascotas</dt>
                  <dd>{siNo(detalle.hogar.permiteMascotas)}</dd>
                </div>
                <div>
                  <dt>Patio o jardín</dt>
                  <dd>{siNo(detalle.hogar.tieneJardin)}</dd>
                </div>
                <div>
                  <dt>Personas en casa</dt>
                  <dd>{detalle.hogar.personasEnCasa}</dd>
                </div>
                <div>
                  <dt>Alérgicos</dt>
                  <dd>{siNo(detalle.hogar.alergicosEnCasa)}</dd>
                </div>
              </dl>
            </section>
            <section className="detail-panel" aria-label="Experiencia">
              <h3>Experiencia</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Ha tenido mascotas</dt>
                  <dd>{siNo(detalle.experiencia.haTenidoMascotasAntes)}</dd>
                </div>
                <div>
                  <dt>Tiene mascotas hoy</dt>
                  <dd>
                    {detalle.experiencia.tieneMascotasActualmente
                      ? detalle.experiencia.descripcionMascotasActuales || 'Sí'
                      : 'No'}
                  </dd>
                </div>
                {detalle.experiencia.experienciaConAnimalesEspeciales && (
                  <div>
                    <dt>Cuidados especiales</dt>
                    <dd>{detalle.experiencia.experienciaConAnimalesEspeciales}</dd>
                  </div>
                )}
              </dl>
            </section>
            <section className="detail-panel" aria-label="Motivación">
              <h3>Por qué quiere adoptar</h3>
              <p className="product-description">{detalle.motivacion}</p>
            </section>

            {detalle.motivoDecision && (
              <div className="booking-reason">
                <strong>Última decisión</strong>
                <p>
                  {detalle.motivoDecision}
                  {detalle.decididoEn ? ` · ${fechaLarga(detalle.decididoEn)}` : ''}
                </p>
              </div>
            )}

            {calificable ? (
              <>
                <fieldset className="booking-fieldset">
                  <legend>Calificación del adoptante</legend>
                  <div className="choice-row choice-row--compact">
                    {[1, 2, 3, 4, 5].map((valor) => (
                      <label
                        className={`choice-card${calificacion === valor ? ' is-selected' : ''}`}
                        key={valor}
                      >
                        <input
                          checked={calificacion === valor}
                          name="calificacion"
                          onChange={() => setCalificacion(valor)}
                          type="radio"
                        />
                        <span aria-hidden="true">{'★'.repeat(valor)}</span>
                        <span className="sr-only">{valor} de 5</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="booking-fieldset">
                  <legend>Siguiente paso</legend>
                  <div className="choice-row choice-row--compact">
                    {acciones.map((accion) => (
                      <label
                        className={`choice-card${nuevoEstado === accion.a ? ' is-selected' : ''}`}
                        key={accion.a}
                      >
                        <input
                          checked={nuevoEstado === accion.a}
                          name="nuevoEstado"
                          onChange={() => setNuevoEstado(accion.a)}
                          type="radio"
                        />
                        {accion.texto}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <label className="field">
                  <span>Motivo {pideMotivo ? '*' : '(opcional)'}</span>
                  <textarea
                    className={`control textarea${errores.motivo ? ' control--error' : ''}`}
                    maxLength={MOTIVO_MAX}
                    onChange={(evento) => setMotivo(evento.target.value)}
                    placeholder="El tutor verá este motivo en el estado de su solicitud."
                    rows={3}
                    value={motivo}
                  />
                  {errores.motivo && <small className="field-error">{errores.motivo}</small>}
                </label>
              </>
            ) : (
              <p className="field__hint">Esta solicitud ya está cerrada y no admite más cambios.</p>
            )}

            {errores.general && (
              <AlertBox tone="error" title="No se pudo guardar">
                {errores.general}
              </AlertBox>
            )}

            <div className="form-actions">
              <VetoButton onClick={() => setDetalle(null)} variant="secondary">
                Cerrar
              </VetoButton>
              {calificable && (
                <VetoButton
                  loading={guardando}
                  onClick={() => void guardar()}
                  variant={
                    nuevoEstado === 'RECHAZADA' || nuevoEstado === 'CANCELADA'
                      ? 'danger'
                      : 'primary'
                  }
                >
                  Guardar revisión
                </VetoButton>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
