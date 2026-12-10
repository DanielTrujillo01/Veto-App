'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './received-reviews-demo.module.css';

type ResenaRecibida = {
  tutorNombre: string;
  calificacion: number;
  comentario: string | null;
  creadaEn: string;
};
type ResumenResenas = {
  cantidadResenas: number;
  promedioPublicado: number | null;
};
type RespuestaResenas = { resumen: ResumenResenas; resenas: ResenaRecibida[] };

function fechaLegible(valor: string) {
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(valor));
}

function Estrellas({ valor }: { valor: number }) {
  return (
    <span className={styles.stars} aria-label={`${valor} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((estrella) => (
        <span
          aria-hidden="true"
          className={estrella <= valor ? styles.starActive : ''}
          key={estrella}
        >
          {estrella <= valor ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

function explicarError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Inicia sesión con una cuenta de aliado para consultar sus reseñas.';
    if (error.status === 403) return 'Esta consulta está disponible para cuentas con rol aliado.';
    if (error.status === 404) return 'La cuenta no tiene un perfil de aliado asociado.';
    return error.message;
  }
  return 'No pudimos cargar tus reseñas. Comprueba tu conexión e inténtalo de nuevo.';
}

export function Hu064ReceivedReviewsDemo() {
  const [respuesta, setRespuesta] = useState<RespuestaResenas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setRespuesta(await api<RespuestaResenas>('/aliados/me/resenas'));
    } catch (causa) {
      setRespuesta(null);
      setError(explicarError(causa));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const totalPublicadas = respuesta?.resenas.length ?? 0;
  const promedio = respuesta?.resumen.promedioPublicado ?? null;

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>VETO · PRUEBA DE DESARROLLO · HU-064</p>
            <h1>Lo que opinan de tu aliado</h1>
            <p>Consulta tus calificaciones y las reseñas que están publicadas.</p>
          </div>
          <span className={styles.accountBadge}>
            <span aria-hidden="true">✓</span> Vista de aliado
          </span>
        </header>

        {error && (
          <AlertBox title="No pudimos cargar tus reseñas" tone="error">
            {error}{' '}
            {error.startsWith('Inicia sesión') && (
              <Link className="text-action" href="/ingresar?returnTo=%2Fdev%2Fhu-064">
                Ingresar
              </Link>
            )}
          </AlertBox>
        )}

        <section className={styles.panel} aria-label="Calificaciones recibidas">
          <div className={styles.toolbar}>
            <div>
              <p className={styles.sectionLabel}>RESUMEN DE OPINIONES</p>
              <h2>Tus reseñas recibidas</h2>
            </div>
            <VetoButton disabled={cargando} onClick={() => void cargar()} variant="secondary">
              {cargando ? 'Actualizando…' : 'Actualizar'}
            </VetoButton>
          </div>

          {respuesta && (
            <div className={styles.summary} aria-live="polite">
              <article className={styles.metric}>
                <span className={styles.metricLabel}>Promedio publicado</span>
                <div className={styles.averageLine}>
                  <strong>{promedio === null ? '—' : promedio.toFixed(1)}</strong>
                  {promedio !== null && <Estrellas valor={Math.round(promedio)} />}
                </div>
                <span className={styles.metricHint}>Calculado con reseñas visibles</span>
              </article>
              <article className={styles.metric}>
                <span className={styles.metricLabel}>Reseñas publicadas</span>
                <strong className={styles.metricNumber}>{totalPublicadas}</strong>
                <span className={styles.metricHint}>Opiniones visibles en tu perfil</span>
              </article>
              <article className={styles.metric}>
                <span className={styles.metricLabel}>Total recibido</span>
                <strong className={styles.metricNumber}>{respuesta.resumen.cantidadResenas}</strong>
                <span className={styles.metricHint}>Incluye reseñas en moderación u ocultas</span>
              </article>
            </div>
          )}

          <div className={styles.listHeader}>
            <div>
              <h2>Opiniones de tutores</h2>
              <p>Solo se muestran las reseñas publicadas.</p>
            </div>
            {respuesta && (
              <span>
                {totalPublicadas} {totalPublicadas === 1 ? 'opinión' : 'opiniones'}
              </span>
            )}
          </div>

          {cargando && !respuesta ? (
            <div className={styles.loading} role="status">
              Cargando reseñas…
            </div>
          ) : !respuesta ? null : respuesta.resenas.length === 0 ? (
            <div className={styles.empty}>
              <span aria-hidden="true">✦</span>
              <h3>
                {respuesta.resumen.cantidadResenas === 0
                  ? 'Aún no has recibido reseñas'
                  : 'No tienes reseñas publicadas'}
              </h3>
              <p>
                {respuesta.resumen.cantidadResenas === 0
                  ? 'Cuando un tutor comparta su experiencia después de una cita, la verás aquí.'
                  : 'Las reseñas en otros estados no aparecen en este listado ni en el promedio.'}
              </p>
            </div>
          ) : (
            <ul className={styles.reviews}>
              {respuesta?.resenas.map((resena, indice) => (
                <li className={styles.review} key={`${resena.creadaEn}-${indice}`}>
                  <div className={styles.avatar} aria-hidden="true">
                    {resena.tutorNombre.trim().charAt(0).toLocaleUpperCase('es-CO') || 'T'}
                  </div>
                  <article className={styles.reviewBody}>
                    <div className={styles.reviewTop}>
                      <div>
                        <h3>{resena.tutorNombre}</h3>
                        <time dateTime={resena.creadaEn}>{fechaLegible(resena.creadaEn)}</time>
                      </div>
                      <Estrellas valor={resena.calificacion} />
                    </div>
                    <p className={styles.comment}>
                      {resena.comentario || 'El tutor no dejó un comentario.'}
                    </p>
                  </article>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.privacyNote}>
            Esta información corresponde al aliado asociado a tu cuenta.
          </p>
        </section>
      </div>
    </main>
  );
}
