'use client';

import { useEffect, useState } from 'react';
import type { CitaDetalle, Disponibilidad, EspacioDisponible } from '@veto/shared';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { diaEnColombia, horaEnColombia } from '@/lib/fechas';

export function GestionTutor({ cita, onCambio }: { cita: CitaDetalle; onCambio: () => void }) {
  const [accion, setAccion] = useState<'cancelar' | 'reprogramar' | null>(null);
  const [fecha, setFecha] = useState(() => diaEnColombia(new Date()));
  const [espacios, setEspacios] = useState<EspacioDisponible[]>([]);
  const [seleccion, setSeleccion] = useState('');
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (accion !== 'reprogramar' || !fecha || !cita.veterinario) return;
    let vigente = true;
    setCargando(true);
    setError('');
    setEspacios([]);
    setSeleccion('');
    const query = new URLSearchParams({
      servicioId: cita.servicio.id,
      veterinarioId: cita.veterinario.id,
      desde: fecha,
      hasta: fecha,
    });
    void api<Disponibilidad>(`/aliados/${cita.aliado.id}/disponibilidad?${query}`)
      .then((resultado) => {
        if (vigente) {
          setEspacios(
            resultado.espacios.filter((espacio) => Date.parse(espacio.inicio) > Date.now()),
          );
        }
      })
      .catch((causa: unknown) => {
        if (vigente)
          setError(
            causa instanceof ApiError ? causa.message : 'No pudimos consultar los horarios.',
          );
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [accion, cita.aliado.id, cita.servicio.id, cita.veterinario, fecha, recarga]);

  async function guardar() {
    if (!accion || (accion === 'reprogramar' && !seleccion)) return;
    setGuardando(true);
    setError('');
    try {
      await api(
        accion === 'cancelar' ? `/citas/${cita.id}` : `/citas/${cita.id}/reprogramar`,
        accion === 'cancelar'
          ? { method: 'DELETE' }
          : { method: 'PATCH', body: JSON.stringify({ inicio: seleccion }) },
      );
      setAccion(null);
      onCambio();
    } catch (causa) {
      setError(
        causa instanceof ApiError
          ? causa.message
          : 'No pudimos guardar el cambio. Inténtalo de nuevo.',
      );
    } finally {
      setGuardando(false);
    }
  }

  if (!['AGENDADA', 'PENDIENTE'].includes(cita.estado) || Date.parse(cita.inicio) <= Date.now()) {
    return null;
  }

  return (
    <section className="detail-panel" aria-labelledby="gestionar-cita">
      <h2 id="gestionar-cita">Gestionar mi cita</h2>
      <p>Si necesitas cambiar tus planes, puedes cancelar o elegir otro horario disponible.</p>
      {!accion ? (
        <div className="form-actions">
          <VetoButton onClick={() => setAccion('reprogramar')} variant="secondary">
            Reprogramar
          </VetoButton>
          <VetoButton onClick={() => setAccion('cancelar')} variant="tertiary">
            Cancelar cita
          </VetoButton>
        </div>
      ) : accion === 'cancelar' ? (
        <div className="form-stack">
          <p>¿Confirmas que quieres cancelar esta cita? Esta acción no se puede deshacer.</p>
          <div className="form-actions">
            <VetoButton
              disabled={guardando}
              onClick={() => {
                setAccion(null);
                setError('');
              }}
              variant="secondary"
            >
              Volver
            </VetoButton>
            <VetoButton loading={guardando} onClick={() => void guardar()} variant="danger">
              Confirmar cancelación
            </VetoButton>
          </div>
        </div>
      ) : (
        <div className="form-stack">
          <p>Conservarás el servicio, la mascota y el profesional de tu cita.</p>
          {cita.veterinario ? (
            <>
              <label className="field">
                <span>Elige una fecha</span>
                <input
                  className="control"
                  min={diaEnColombia(new Date())}
                  onChange={(e) => setFecha(e.target.value)}
                  type="date"
                  value={fecha}
                />
              </label>
              {cargando ? (
                <p aria-live="polite">Consultando horarios…</p>
              ) : !error && fecha && espacios.length === 0 ? (
                <p>No hay horarios disponibles para esta fecha. Prueba otro día.</p>
              ) : (
                <div className="booking-slots" role="group" aria-label="Horarios disponibles">
                  {espacios.map((espacio) => (
                    <button
                      aria-pressed={seleccion === espacio.inicio}
                      className={`booking-slot${seleccion === espacio.inicio ? ' is-active' : ''}`}
                      key={espacio.inicio}
                      onClick={() => setSeleccion(espacio.inicio)}
                      type="button"
                    >
                      <strong>{horaEnColombia(espacio.inicio)}</strong>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <AlertBox tone="warning" title="No se puede consultar disponibilidad">
              Esta cita no tiene un veterinario asignado. Contacta al aliado para recibir ayuda.
            </AlertBox>
          )}
          <div className="form-actions">
            <VetoButton
              disabled={guardando}
              onClick={() => {
                setAccion(null);
                setError('');
              }}
              variant="secondary"
            >
              Volver
            </VetoButton>
            <VetoButton
              disabled={!seleccion || cargando}
              loading={guardando}
              onClick={() => void guardar()}
            >
              Confirmar nuevo horario
            </VetoButton>
          </div>
        </div>
      )}
      {error && (
        <AlertBox tone="error" title="No se pudo completar la solicitud">
          {error}{' '}
          {accion === 'reprogramar' && !seleccion && (
            <VetoButton onClick={() => setRecarga((valor) => valor + 1)} variant="secondary">
              Reintentar
            </VetoButton>
          )}
        </AlertBox>
      )}
    </section>
  );
}
