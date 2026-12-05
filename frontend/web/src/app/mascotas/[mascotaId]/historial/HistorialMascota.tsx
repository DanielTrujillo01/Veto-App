'use client';

/**
 * HU-011 · Historial de la mascota para su tutor.
 *
 * API: GET /mascotas/:mascotaId/historial (documentada en apps/api/src/modules/README.md). Solo
 * para el tutor de la mascota; para cualquier otra la API responde 404.
 *
 * Muestra las citas ya cerradas (finalizadas, no asistió y canceladas) con fecha, estado,
 * servicio, aliado y veterinario. Las finalizadas traen las recomendaciones y el registro
 * clínico si el veterinario ya lo cerró; si no, "Registro clínico en elaboración".
 *
 * Diseño: la misma ficha que la historia clínica (clinic-profile, clinic-booking-card,
 * detail-panel, booking-reason) y los estados de cita de lib/citas. Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { HistorialMascota as Historial } from '@veto/shared';
import { RegistroClinicoDetalle } from '@/components/RegistroClinicoDetalle';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ESTADO_CITA } from '@/lib/citas';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { ConsultasMascota } from './ConsultasMascota';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'no-existe' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'listo'; historial: Historial };

export function HistorialMascota({ mascotaId }: { mascotaId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  const cargar = useCallback(async () => {
    setEstado({ tipo: 'cargando' });
    try {
      setEstado({
        tipo: 'listo',
        historial: await api<Historial>(`/mascotas/${mascotaId}/historial`),
      });
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) {
        return setEstado({ tipo: 'sin-sesion' });
      }
      if (causa instanceof ApiError && [400, 403, 404].includes(causa.status)) {
        return setEstado({ tipo: 'no-existe' });
      }
      setEstado({ tipo: 'error' });
    }
  }, [mascotaId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (estado.tipo === 'cargando') {
    return (
      <div className="clinic-profile" aria-busy="true" aria-label="Cargando historial">
        <span className="skeleton service-card-skeleton" />
        <span className="skeleton service-card-skeleton" />
      </div>
    );
  }
  if (estado.tipo === 'sin-sesion') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="info" title="Inicia sesión para ver el historial de tu mascota">
          <Link
            className="text-action"
            href={`/ingresar?returnTo=${encodeURIComponent(`/mascotas/${mascotaId}/historial`)}`}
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
          <h1>No encontramos esta mascota</h1>
          <p>No existe o no está registrada en tu cuenta.</p>
          <Link className="veto-button veto-button--primary" href="/mascotas">
            Ir a mis mascotas
          </Link>
        </div>
      </div>
    );
  }
  if (estado.tipo === 'error') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="error" title="No pudimos cargar el historial">
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      </div>
    );
  }

  const { mascota, eventos } = estado.historial;
  const atendidas = eventos.filter((e) => e.estado === 'FINALIZADA').length;

  return (
    <div className="clinic-profile">
      <Link className="text-action" href="/mascotas">
        ← Mis mascotas
      </Link>
      <div className="clinic-profile__hero">
        <div className="clinic-profile__copy">
          <StatusBadge tone="success">{mascota.especie}</StatusBadge>
          <h1>Historial de {mascota.nombre}</h1>
          <p>Sus citas, las recomendaciones de los profesionales y sus registros clínicos.</p>
        </div>
        <aside aria-label="Resumen" className="clinic-booking-card">
          <span className="eyebrow eyebrow--dark">RESUMEN</span>
          <strong>
            {atendidas} {atendidas === 1 ? 'atención' : 'atenciones'}
          </strong>
          <p>
            {eventos.length} {eventos.length === 1 ? 'cita cerrada' : 'citas cerradas'} en total.
          </p>
          <small>Tus próximas citas siguen en el detalle de cada reserva.</small>
        </aside>
      </div>

      <section aria-labelledby="historial-eventos" className="detail-panel">
        <h2 id="historial-eventos">Historial</h2>
        {eventos.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <h3>{mascota.nombre} todavía no tiene historial</h3>
            <p>Cuando una de sus citas termine, la verás aquí con su estado y recomendaciones.</p>
            <Link className="veto-button veto-button--primary" href="/buscar">
              Buscar un servicio
            </Link>
          </div>
        ) : (
          <div className="detail-side">
            {eventos.map((evento) => {
              const estadoCita = ESTADO_CITA[evento.estado];
              return (
                <article
                  aria-labelledby={`evento-${evento.citaId}`}
                  className="detail-panel"
                  key={evento.citaId}
                >
                  <div className="detail-panel__head">
                    <div>
                      <p className="eyebrow eyebrow--dark">
                        {fechaLarga(evento.fecha)} · {horaEnColombia(evento.fecha)}
                      </p>
                      <h2 id={`evento-${evento.citaId}`}>{evento.servicio}</h2>
                      <small className="field__hint">
                        {evento.aliado}
                        {evento.veterinario && evento.veterinario !== evento.aliado
                          ? ` · ${evento.veterinario}`
                          : ''}
                      </small>
                    </div>
                    <StatusBadge tone={estadoCita.tono}>{estadoCita.texto}</StatusBadge>
                  </div>
                  {evento.estado === 'FINALIZADA' && (
                    <>
                      <div className="booking-reason">
                        <strong>Recomendaciones del profesional</strong>
                        <p>{evento.recomendaciones || 'El profesional no dejó recomendaciones.'}</p>
                      </div>
                      {evento.registro ? (
                        <RegistroClinicoDetalle registro={evento.registro} />
                      ) : evento.registroEnElaboracion ? (
                        <p className="field__hint">Registro clínico en elaboración.</p>
                      ) : null}
                    </>
                  )}
                  <Link className="text-action" href={`/citas/${evento.citaId}`}>
                    Ver cita
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* HU-043: registros de consulta que dejó el veterinario */}
      <ConsultasMascota mascotaId={mascotaId} nombre={mascota.nombre} />
    </div>
  );
}
