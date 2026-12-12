'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './resenas.module.css';

type Aliado = { id: string; nombre: string; descripcion: string | null; tipo: string };
type Resena = {
  tutorNombre: string;
  calificacion: number;
  comentario: string | null;
  creadaEn: string;
};
type Resumen = {
  aliadoId: string;
  cantidadResenas: number;
  promedio: number | null;
  resenas: Resena[];
};

function Estrellas({ valor, grande = false }: { valor: number; grande?: boolean }) {
  const redondeado = Math.round(valor);
  return (
    <span
      className={`${styles.stars}${grande ? ` ${styles.starsLarge}` : ''}`}
      aria-label={`${valor} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((estrella) => (
        <span
          aria-hidden="true"
          className={estrella <= redondeado ? styles.starActive : ''}
          key={estrella}
        >
          {estrella <= redondeado ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

function fechaLegible(fecha: string) {
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(fecha));
}

export default function ExplorarResenasPage() {
  const [aliados, setAliados] = useState<Aliado[]>([]);
  const [aliadoId, setAliadoId] = useState('');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargandoAliados, setCargandoAliados] = useState(true);
  const [cargandoResenas, setCargandoResenas] = useState(false);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);
  const secuenciaConsulta = useRef(0);
  const seleccionado = aliados.find((aliado) => aliado.id === aliadoId) ?? null;

  const cargarAliados = useCallback(async () => {
    setCargandoAliados(true);
    setError('');
    setSinSesion(false);
    try {
      const resultado = await api<Aliado[]>('/resenas/aliados');
      setAliados(resultado);
      setAliadoId(
        (actual) => resultado.find((aliado) => aliado.id === actual)?.id ?? resultado[0]?.id ?? '',
      );
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar los aliados.');
    } finally {
      setCargandoAliados(false);
    }
  }, []);

  const cargarResenas = useCallback(async (id: string) => {
    const consultaActual = ++secuenciaConsulta.current;
    setCargandoResenas(true);
    setResumen(null);
    setError('');
    setSinSesion(false);
    try {
      const resultado = await api<Resumen>(`/aliados/${encodeURIComponent(id)}/resenas`);
      if (consultaActual === secuenciaConsulta.current) setResumen(resultado);
    } catch (causa) {
      if (consultaActual !== secuenciaConsulta.current) return;
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar estas reseñas.');
    } finally {
      if (consultaActual === secuenciaConsulta.current) setCargandoResenas(false);
    }
  }, []);

  useEffect(() => {
    void cargarAliados();
  }, [cargarAliados]);

  useEffect(() => {
    if (aliadoId) void cargarResenas(aliadoId);
    else setResumen(null);
  }, [aliadoId, cargarResenas]);

  const aliadosFiltrados = aliados.filter((aliado) =>
    `${aliado.nombre} ${aliado.tipo} ${aliado.descripcion ?? ''}`
      .toLocaleLowerCase('es')
      .includes(busqueda.toLocaleLowerCase('es')),
  );

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className="eyebrow eyebrow--dark">OPINIONES DE LA COMUNIDAD</p>
            <h1>Explora reseñas</h1>
            <p>Conoce las experiencias de otros tutores antes de elegir un aliado.</p>
          </div>
          <nav className={styles.headerActions} aria-label="Navegación de reseñas">
            <Link className="veto-button veto-button--secondary" href="/citas">
              Mis citas
            </Link>
            <Link className="veto-button veto-button--secondary" href="/mis-resenas">
              Mis reseñas
            </Link>
          </nav>
        </header>

        {sinSesion && (
          <AlertBox tone="info" title="Inicia sesión como tutor para explorar reseñas">
            <Link className="text-action" href="/ingresar?returnTo=%2Fresenas">
              Ingresar
            </Link>
          </AlertBox>
        )}
        {error && (
          <AlertBox tone="error" title="No se pudo completar la consulta">
            {error}{' '}
            <VetoButton
              onClick={() =>
                seleccionado ? void cargarResenas(seleccionado.id) : void cargarAliados()
              }
              variant="secondary"
            >
              Reintentar
            </VetoButton>
          </AlertBox>
        )}

        <div className={styles.layout}>
          <aside className={styles.directory} aria-label="Directorio de aliados">
            <div className={styles.directoryHeader}>
              <div>
                <p className={styles.sectionLabel}>DIRECTORIO</p>
                <h2>Explorar aliados</h2>
              </div>
              <span className={styles.resultCount}>{aliados.length}</span>
            </div>
            <label className={styles.search}>
              <span className={styles.srOnly}>Buscar aliados</span>
              <span aria-hidden="true">⌕</span>
              <input
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Buscar por nombre o tipo"
                value={busqueda}
              />
            </label>
            {cargandoAliados ? (
              <p className={styles.status} aria-live="polite">
                Cargando aliados…
              </p>
            ) : aliadosFiltrados.length === 0 ? (
              <p className={styles.status}>
                {aliados.length
                  ? 'No encontramos aliados con esa búsqueda.'
                  : 'No hay aliados para mostrar.'}
              </p>
            ) : (
              <ul className={styles.allyList}>
                {aliadosFiltrados.map((aliado) => {
                  const activo = seleccionado?.id === aliado.id;
                  return (
                    <li key={aliado.id}>
                      <button
                        aria-pressed={activo}
                        className={`${styles.allyButton}${activo ? ` ${styles.allySelected}` : ''}`}
                        onClick={() => setAliadoId(aliado.id)}
                        type="button"
                      >
                        <span className={styles.allyIcon} aria-hidden="true">
                          {aliado.tipo.toLowerCase().includes('tienda') ? '⌂' : '✚'}
                        </span>
                        <span className={styles.allyInfo}>
                          <strong>{aliado.nombre}</strong>
                          <small>{aliado.tipo.replaceAll('_', ' ')}</small>
                        </span>
                        <span className={styles.chevron} aria-hidden="true">
                          ›
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <section
            className={styles.detail}
            aria-live="polite"
            aria-label="Reseñas del aliado seleccionado"
          >
            {!seleccionado ? (
              <div className={styles.emptyState}>
                <span aria-hidden="true">✦</span>
                <h2>Elige un aliado</h2>
                <p>Sus calificaciones y reseñas aparecerán aquí.</p>
              </div>
            ) : (
              <>
                <div className={styles.profile}>
                  <div className={styles.profileIcon} aria-hidden="true">
                    ✚
                  </div>
                  <div className={styles.profileText}>
                    <p className={styles.sectionLabel}>PERFIL DEL ALIADO</p>
                    <h2>{seleccionado.nombre}</h2>
                    <p>{seleccionado.descripcion || seleccionado.tipo.replaceAll('_', ' ')}</p>
                  </div>
                  <VetoButton
                    disabled={cargandoResenas}
                    onClick={() => void cargarResenas(seleccionado.id)}
                    variant="secondary"
                  >
                    Actualizar
                  </VetoButton>
                </div>

                {cargandoResenas ? (
                  <p className={styles.status} aria-live="polite">
                    Cargando reseñas…
                  </p>
                ) : resumen ? (
                  <>
                    <div className={styles.ratingPanel}>
                      <strong className={styles.average}>
                        {resumen.promedio?.toFixed(1) ?? '—'}
                      </strong>
                      <div>
                        <Estrellas grande valor={resumen.promedio ?? 0} />
                        <p>
                          {resumen.cantidadResenas}{' '}
                          {resumen.cantidadResenas === 1 ? 'reseña' : 'reseñas'} publicadas
                        </p>
                      </div>
                    </div>
                    <div className={styles.reviewHeading}>
                      <p className={styles.sectionLabel}>OPINIONES DE LA COMUNIDAD</p>
                      <h3>Lo que cuentan otros tutores</h3>
                    </div>
                    {resumen.resenas.length === 0 ? (
                      <div className={styles.noReviews}>
                        <span aria-hidden="true">☆</span>
                        <strong>Aún no hay reseñas</strong>
                        <p>Cuando otros tutores compartan su experiencia, aparecerá aquí.</p>
                      </div>
                    ) : (
                      <ul className={styles.reviews}>
                        {resumen.resenas.map((resena, indice) => (
                          <li className={styles.review} key={`${resena.creadaEn}-${indice}`}>
                            <div className={styles.reviewTop}>
                              <div className={styles.author}>
                                <span className={styles.avatar} aria-hidden="true">
                                  {resena.tutorNombre.slice(0, 1).toUpperCase()}
                                </span>
                                <div>
                                  <strong>{resena.tutorNombre}</strong>
                                  <small>Tutor de la comunidad</small>
                                </div>
                              </div>
                              <time dateTime={resena.creadaEn}>
                                {fechaLegible(resena.creadaEn)}
                              </time>
                            </div>
                            <Estrellas valor={resena.calificacion} />
                            {resena.comentario && (
                              <p className={styles.comment}>{resena.comentario}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
