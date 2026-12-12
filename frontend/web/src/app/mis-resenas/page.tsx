'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ResenaCitaAction } from '@/components/ResenaCitaAction';
import { api, ApiError } from '@/lib/api';
import { fechaLarga } from '@/lib/fechas';
import styles from './mis-resenas.module.css';

type ResenaPropia = {
  citaId: string;
  aliadoNombre: string;
  servicioNombre: string;
  mascotaNombre: string;
  fecha: string;
  calificacion: number;
  comentario: string | null;
  moderacion: string;
};

function Estrellas({ valor }: { valor: number }) {
  return (
    <span className={styles.stars} aria-label={`${valor} de 5 estrellas`}>
      {'★'.repeat(valor)}
      <span>{'☆'.repeat(5 - valor)}</span>
    </span>
  );
}

export default function MisResenasPage() {
  const [resenas, setResenas] = useState<ResenaPropia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      setResenas(await api<ResenaPropia[]>('/resenas/me'));
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar tus reseñas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow eyebrow--dark">TUS EXPERIENCIAS</p>
          <h1>Mis reseñas</h1>
          <p>Consulta lo que has compartido y actualiza tu opinión cuando quieras.</p>
        </div>
        <Link className="veto-button veto-button--secondary" href="/citas">
          Volver a mis citas
        </Link>
      </div>

      <section className={`workspace-card ${styles.list}`} aria-labelledby="mis-resenas-title">
        <div className="workspace-card__title-row">
          <h2 id="mis-resenas-title">Lo que has compartido</h2>
          {!cargando && <span className={styles.count}>{resenas.length}</span>}
        </div>
        {cargando ? (
          <p aria-live="polite">Cargando tus reseñas…</p>
        ) : sinSesion ? (
          <AlertBox tone="info" title="Inicia sesión para ver tus reseñas">
            <Link className="text-action" href="/ingresar?returnTo=%2Fmis-resenas">
              Ingresar
            </Link>
          </AlertBox>
        ) : error ? (
          <AlertBox tone="error" title="No se pudieron cargar tus reseñas">
            {error}{' '}
            <VetoButton onClick={() => void cargar()} variant="secondary">
              Reintentar
            </VetoButton>
          </AlertBox>
        ) : resenas.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <span className="empty-state__illustration" aria-hidden="true">
              ♡
            </span>
            <h3>Aún no has publicado reseñas</h3>
            <p>Después de una cita finalizada, podrás dejar tu opinión desde Mis citas.</p>
            <Link className="veto-button veto-button--secondary" href="/citas">
              Ver mis citas
            </Link>
          </div>
        ) : (
          <ul className={styles.reviews}>
            {resenas.map((resena) => (
              <li className={styles.review} key={resena.citaId}>
                <div className={styles.reviewHeading}>
                  <div>
                    <p className={styles.ally}>{resena.aliadoNombre}</p>
                    <h3>{resena.servicioNombre}</h3>
                    <p className={styles.meta}>
                      {resena.mascotaNombre} · {fechaLarga(resena.fecha)}
                    </p>
                  </div>
                  <span className={styles.status}>
                    {resena.moderacion === 'PUBLICADO' ? 'Publicada' : 'En revisión'}
                  </span>
                </div>
                <Estrellas valor={resena.calificacion} />
                <p className={styles.comment}>{resena.comentario || 'Sin comentario.'}</p>
                <ResenaCitaAction citaId={resena.citaId} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
