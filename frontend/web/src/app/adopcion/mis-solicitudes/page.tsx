'use client';

/**
 * HU-091 · HU-092 · Mis solicitudes de adopción (tutor).
 *
 * API:
 *   GET   /adopciones/mis-solicitudes                       → SolicitudAdopcionTutor[]
 *   PATCH /adopciones/mis-solicitudes/:solicitudId/cancelar → 409 si el estado ya no lo permite
 *
 * Diseño: workspace-page + agenda-list como "Mis citas"; la confirmación usa workspace-modal.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { SolicitudAdopcionTutor } from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ESTADO_SOLICITUD, SOLICITUD_CANCELABLE } from '@/lib/adopcion';
import { fechaLarga } from '@/lib/fechas';

export default function MisSolicitudes() {
  const [solicitudes, setSolicitudes] = useState<SolicitudAdopcionTutor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);
  const [porCancelar, setPorCancelar] = useState<SolicitudAdopcionTutor | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [aviso, setAviso] = useState<{ tono: 'success' | 'error'; texto: string } | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      setSolicitudes(await api<SolicitudAdopcionTutor[]>('/adopciones/mis-solicitudes'));
    } catch (causa) {
      if (causa instanceof ApiError && (causa.status === 401 || causa.status === 403)) {
        setSinSesion(true);
      } else {
        setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar tus solicitudes.');
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function cancelar() {
    if (!porCancelar) return;
    setCancelando(true);
    try {
      await api(`/adopciones/mis-solicitudes/${porCancelar.id}/cancelar`, { method: 'PATCH' });
      setAviso({
        tono: 'success',
        texto: `Cancelaste la solicitud para adoptar a ${porCancelar.mascotaNombre}.`,
      });
      await cargar();
    } catch (causa) {
      setAviso({
        tono: 'error',
        texto:
          causa instanceof ApiError
            ? causa.message
            : 'No pudimos cancelar la solicitud. Intenta de nuevo.',
      });
      if (causa instanceof ApiError && causa.status === 409) await cargar();
    } finally {
      setCancelando(false);
      setPorCancelar(null);
    }
  }

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow eyebrow--dark">UN NUEVO HOGAR</p>
          <h1>Mis solicitudes de adopción</h1>
          <p>
            Sigue el proceso de cada solicitud: revisión, entrevista y decisión de la fundación.
          </p>
        </div>
        <Link className="veto-button veto-button--secondary" href="/adopcion">
          Ver mascotas en adopción
        </Link>
      </div>

      {aviso && (
        <AlertBox
          tone={aviso.tono}
          title={aviso.tono === 'success' ? 'Solicitud cancelada' : 'No se pudo cancelar'}
        >
          {aviso.texto}
        </AlertBox>
      )}

      <section className="workspace-card" aria-labelledby="solicitudes-titulo">
        <div className="workspace-card__title-row">
          <h2 id="solicitudes-titulo">Tus solicitudes</h2>
        </div>
        {cargando ? (
          <p aria-live="polite">Cargando tus solicitudes…</p>
        ) : sinSesion ? (
          <AlertBox tone="info" title="Inicia sesión como tutor para ver tus solicitudes">
            <Link className="text-action" href="/ingresar?returnTo=%2Fadopcion%2Fmis-solicitudes">
              Ingresar
            </Link>
          </AlertBox>
        ) : error ? (
          <AlertBox tone="error" title="No se pudieron cargar tus solicitudes">
            {error}{' '}
            <VetoButton onClick={() => void cargar()} variant="secondary">
              Reintentar
            </VetoButton>
          </AlertBox>
        ) : solicitudes.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <span className="empty-state__illustration" aria-hidden="true">
              ♡
            </span>
            <h3>Aún no has enviado solicitudes</h3>
            <p>Cuando quieras adoptar, llena el formulario desde la ficha de la mascota.</p>
            <Link className="veto-button veto-button--primary" href="/adopcion">
              Conocer mascotas
            </Link>
          </div>
        ) : (
          <ul className="agenda-list">
            {solicitudes.map((solicitud) => {
              const estado = ESTADO_SOLICITUD[solicitud.estado];
              return (
                <li className="agenda-item agenda-item--tutor" key={solicitud.id}>
                  <div className="agenda-item__body">
                    <strong>{solicitud.mascotaNombre}</strong>
                    <span>{estado.ayuda}</span>
                    {solicitud.motivoDecision && (
                      <span>
                        <b>Motivo:</b> {solicitud.motivoDecision}
                      </span>
                    )}
                    <small>
                      Enviada el {fechaLarga(solicitud.creadoEn)} · actualizada el{' '}
                      {fechaLarga(solicitud.estadoActualizadoEn)}
                    </small>
                  </div>
                  <div className="agenda-item__actions">
                    <StatusBadge tone={estado.tono}>{estado.texto}</StatusBadge>
                    {SOLICITUD_CANCELABLE.includes(solicitud.estado) && (
                      <VetoButton onClick={() => setPorCancelar(solicitud)} variant="secondary">
                        Cancelar
                      </VetoButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {porCancelar && (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="cancelar-solicitud-titulo"
            aria-modal="true"
            className="workspace-modal workspace-modal--small"
            role="alertdialog"
          >
            <p className="eyebrow eyebrow--dark">CONFIRMA EL CAMBIO</p>
            <h2 id="cancelar-solicitud-titulo">
              ¿Cancelar tu solicitud para adoptar a {porCancelar.mascotaNombre}?
            </h2>
            <p>
              La fundación dejará de tratarla como activa. Si cambias de opinión tendrás que enviar
              una nueva solicitud.
            </p>
            <div className="form-actions">
              <VetoButton onClick={() => setPorCancelar(null)} variant="secondary">
                Volver
              </VetoButton>
              <VetoButton loading={cancelando} onClick={() => void cancelar()} variant="danger">
                Cancelar solicitud
              </VetoButton>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
