'use client';

/**
 * HU-017 · Historia clínica de la mascota.
 *
 * API: GET /mascotas/:mascotaId/historia-clinica (documentada en apps/api/src/modules/README.md).
 * La ven quien atiende a la mascota (administrador o veterinario de un aliado con una cita con
 * ella), con todos los registros, y el tutor, solo con los registros cerrados. A los demás la API
 * les responde 404.
 *
 * Diseño: la misma ficha del detalle de la cita (clinic-profile, clinic-booking-card,
 * detail-columns, detail-panel, detail-facts, booking-reason). Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { HistoriaClinica } from '@veto/shared';
import { RegistroClinicoDetalle } from '@/components/RegistroClinicoDetalle';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { edadDeMascota } from '@/lib/historia-clinica';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'no-existe' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'listo'; historia: HistoriaClinica };

export function HistoriaClinicaMascota({ mascotaId }: { mascotaId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  const cargar = useCallback(async () => {
    setEstado({ tipo: 'cargando' });
    try {
      setEstado({
        tipo: 'listo',
        historia: await api<HistoriaClinica>(`/mascotas/${mascotaId}/historia-clinica`),
      });
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401)
        return setEstado({ tipo: 'sin-sesion' });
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
      <div className="clinic-profile" aria-busy="true" aria-label="Cargando historia clínica">
        <span className="skeleton service-card-skeleton" />
        <span className="skeleton service-card-skeleton" />
      </div>
    );
  }
  if (estado.tipo === 'sin-sesion') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="info" title="Inicia sesión para ver la historia clínica">
          <Link
            className="text-action"
            href={`/ingresar?returnTo=${encodeURIComponent(`/historia-clinica/${mascotaId}`)}`}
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
          <h1>No encontramos esta historia clínica</h1>
          <p>La mascota no existe o no tienes acceso a su historia clínica.</p>
          <Link className="veto-button veto-button--primary" href="/">
            Ir al inicio
          </Link>
        </div>
      </div>
    );
  }
  if (estado.tipo === 'error') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="error" title="No pudimos cargar la historia clínica">
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      </div>
    );
  }

  const { mascota, tutor, atenciones } = estado.historia;
  const edad = edadDeMascota(mascota);
  const datosMascota = [
    ['Especie', mascota.especie],
    ['Sexo', mascota.sexo === 'MACHO' ? 'Macho' : 'Hembra'],
    ['Raza', mascota.raza],
    ['Edad', edad],
    ['Peso', mascota.pesoKg === null ? null : `${mascota.pesoKg.toLocaleString('es-CO')} kg`],
    ['Color', mascota.color],
    ['Chip', mascota.chip],
  ].filter((par): par is [string, string] => Boolean(par[1]));

  return (
    <div className="clinic-profile">
      <div className="clinic-profile__hero">
        <div className="clinic-profile__copy">
          <StatusBadge tone="success">Historia clínica</StatusBadge>
          <h1>{mascota.nombre}</h1>
          <p>
            {mascota.especie}
            {edad ? ` · ${edad}` : ''} · {atenciones.length}{' '}
            {atenciones.length === 1 ? 'atención registrada' : 'atenciones registradas'}
          </p>
        </div>
        <aside aria-label="Tutor" className="clinic-booking-card">
          <span className="eyebrow eyebrow--dark">TUTOR</span>
          <strong>{tutor.nombre}</strong>
          <p>
            {tutor.tipoDocumento && tutor.numeroDocumento
              ? `${tutor.tipoDocumento} ${tutor.numeroDocumento}`
              : 'Documento no registrado'}
          </p>
          <small>
            {tutor.celular} · {tutor.correo}
          </small>
        </aside>
      </div>

      <div className="detail-columns">
        <div className="detail-side">
          <section aria-labelledby="hc-atenciones" className="detail-panel">
            <h2 id="hc-atenciones">Atenciones</h2>
            {atenciones.length === 0 ? (
              <div className="empty-state empty-state--compact">
                <h3>Aún no hay atenciones registradas</h3>
                <p>Cuando se finalice una cita de {mascota.nombre}, aparecerá aquí.</p>
              </div>
            ) : (
              atenciones.map((atencion) => (
                <article
                  aria-labelledby={`atencion-${atencion.citaId}`}
                  className="detail-panel"
                  key={atencion.citaId}
                >
                  <div className="detail-panel__head">
                    <div>
                      <p className="eyebrow eyebrow--dark">
                        {fechaLarga(atencion.fecha)} · {horaEnColombia(atencion.fecha)}
                      </p>
                      <h2 id={`atencion-${atencion.citaId}`}>{atencion.servicio}</h2>
                      <small className="field__hint">
                        {atencion.aliado}
                        {atencion.veterinario && atencion.veterinario !== atencion.aliado
                          ? ` · ${atencion.veterinario}`
                          : ''}
                      </small>
                    </div>
                    <Link className="text-action" href={`/citas/${atencion.citaId}`}>
                      Ver cita
                    </Link>
                  </div>
                  {atencion.registro ? (
                    <RegistroClinicoDetalle registro={atencion.registro} />
                  ) : (
                    <p className="field__hint">Sin registro clínico para esta atención.</p>
                  )}
                  {atencion.recomendaciones && (
                    <div className="booking-reason">
                      <strong>Recomendaciones para el tutor</strong>
                      <p>{atencion.recomendaciones}</p>
                    </div>
                  )}
                </article>
              ))
            )}
          </section>
        </div>
        <div className="detail-side">
          <section aria-labelledby="hc-mascota" className="detail-panel">
            <h2 id="hc-mascota">Datos de la mascota</h2>
            <dl className="detail-facts">
              {datosMascota.map(([etiqueta, valor]) => (
                <div key={etiqueta}>
                  <dt>{etiqueta}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
