'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import styles from './resenas.module.css';

type Aliado = { id: string; nombre: string; descripcion: string | null; tipo: string };
type Resena = {
  tutorNombre: string;
  calificacion: number;
  comentario: string | null;
  creadaEn: string;
};
type Resumen = { cantidadResenas: number; promedio: number | null; resenas: Resena[] };
type Ficha = Aliado & { resumen: Resumen | null };

function Estrellas({ valor }: { valor: number }) {
  return (
    <span className={styles.stars} aria-label={`${valor} de 5 estrellas`}>
      {'★'.repeat(valor)}
      <span>{'☆'.repeat(5 - valor)}</span>
    </span>
  );
}

export default function ExplorarResenasPage() {
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      const aliados = await api<Aliado[]>('/resenas/aliados');
      const resultados = await Promise.allSettled(
        aliados.map(async (aliado) => ({
          ...aliado,
          resumen: await api<Resumen>(`/aliados/${encodeURIComponent(aliado.id)}/resenas`),
        })),
      );
      setFichas(resultados.flatMap((resultado) =>
        resultado.status === 'fulfilled' ? [resultado.value] : [],
      ));
      if (resultados.some((resultado) => resultado.status === 'rejected')) {
        setError('Algunas opiniones no pudieron cargarse. Puedes reintentar.');
      }
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar las reseñas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <div>
          <p className="eyebrow eyebrow--dark">OPINIONES DE LA COMUNIDAD</p>
          <h1>Explora reseñas</h1>
          <p>Compara experiencias de otros tutores antes de elegir un aliado.</p>
        </div>
        <Link className="veto-button veto-button--secondary" href="/mis-resenas">
          Mis reseñas
        </Link>
      </header>

      {sinSesion && (
        <AlertBox tone="info" title="Inicia sesión para explorar las reseñas">
          <Link className="text-action" href="/ingresar?returnTo=%2Fresenas">Ingresar</Link>
        </AlertBox>
      )}
      {error && (
        <AlertBox tone="error" title="No se pudo completar la consulta">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">Reintentar</VetoButton>
        </AlertBox>
      )}
      {cargando ? (
        <p aria-live="polite">Cargando reseñas…</p>
      ) : fichas.length === 0 && !sinSesion ? (
        <div className="empty-state empty-state--compact">
          <h2>No hay aliados para mostrar</h2>
          <p>Vuelve más tarde para conocer nuevas experiencias.</p>
        </div>
      ) : (
        <section className={styles.grid} aria-label="Reseñas por aliado">
          {fichas.map((ficha) => (
            <article className={styles.card} key={ficha.id}>
              <header className={styles.cardHeader}>
                <div>
                  <p className={styles.type}>{ficha.tipo.replaceAll('_', ' ')}</p>
                  <h2>{ficha.nombre}</h2>
                  {ficha.descripcion && <p className={styles.description}>{ficha.descripcion}</p>}
                </div>
                <div className={styles.summary}>
                  <strong>{ficha.resumen?.promedio?.toFixed(1) ?? '—'}</strong>
                  {ficha.resumen?.promedio != null && (
                    <Estrellas valor={Math.round(ficha.resumen.promedio)} />
                  )}
                  <small>{ficha.resumen?.cantidadResenas ?? 0} reseñas</small>
                </div>
              </header>
              {!ficha.resumen?.resenas.length ? (
                <p className={styles.empty}>Aún no hay reseñas publicadas.</p>
              ) : (
                <ul className={styles.reviews}>
                  {ficha.resumen.resenas.map((resena, indice) => (
                    <li key={`${resena.tutorNombre}-${resena.creadaEn}-${indice}`}>
                      <div className={styles.author}>
                        <span className={styles.avatar} aria-hidden="true">
                          {resena.tutorNombre.slice(0, 1).toUpperCase()}
                        </span>
                        <strong>{resena.tutorNombre}</strong>
                      </div>
                      <Estrellas valor={resena.calificacion} />
                      {resena.comentario && <p>{resena.comentario}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
