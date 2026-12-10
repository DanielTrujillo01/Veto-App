'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './moderation-demo.module.css';

type EstadoModeracion = 'PUBLICADO' | 'MARCADO' | 'OCULTO';
type ResenaModerable = {
  id: string;
  aliadoNombre: string;
  calificacion: number;
  comentario: string | null;
  moderacion: EstadoModeracion;
  creadaEn: string;
};
type Filtro = 'TODOS' | EstadoModeracion;
type Decision = Exclude<EstadoModeracion, 'PUBLICADO'> | 'PUBLICADO';

const ESTADOS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todas' },
  { valor: 'PUBLICADO', etiqueta: 'Publicadas' },
  { valor: 'MARCADO', etiqueta: 'Marcadas' },
  { valor: 'OCULTO', etiqueta: 'Ocultas' },
];

const ETIQUETA_ESTADO: Record<EstadoModeracion, string> = {
  PUBLICADO: 'Publicada',
  MARCADO: 'Marcada para revisión',
  OCULTO: 'Oculta',
};

const fecha = (valor: string) =>
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(valor),
  );

function calificar(valor: number) {
  return `${'★'.repeat(valor)}${'☆'.repeat(5 - valor)}`;
}

function mensajeError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Inicia sesión con una cuenta de Equipo Veto para continuar.';
    if (error.status === 403) return 'Esta bandeja es exclusiva de Equipo Veto.';
    return error.message;
  }
  return 'No pudimos completar la operación. Intenta de nuevo.';
}

export function Hu063ModerationDemo() {
  const [resenas, setResenas] = useState<ResenaModerable[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('MARCADO');
  const [seleccionadaId, setSeleccionadaId] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [motivo, setMotivo] = useState('');

  const seleccionada = resenas.find((resena) => resena.id === seleccionadaId) ?? null;

  const cargar = useCallback(
    async (estado: Filtro = filtro) => {
      setCargando(true);
      setError('');
      setMensaje('');
      setDecision(null);
      setMotivo('');
      try {
        const query = estado === 'TODOS' ? '' : `?estado=${estado}`;
        const resultado = await api<{ resenas: ResenaModerable[] }>(
          `/admin/moderacion/resenas${query}`,
        );
        setResenas(resultado.resenas);
        setSeleccionadaId((actual) =>
          resultado.resenas.some((resena) => resena.id === actual)
            ? actual
            : (resultado.resenas[0]?.id ?? ''),
        );
        return true;
      } catch (causa) {
        setResenas([]);
        setSeleccionadaId('');
        setError(mensajeError(causa));
        return false;
      } finally {
        setCargando(false);
      }
    },
    [filtro],
  );

  useEffect(() => {
    void cargar(filtro);
  }, [cargar, filtro]);

  function prepararDecision(estado: Decision) {
    setDecision(estado);
    setMotivo('');
    setError('');
    setMensaje('');
  }

  async function guardarDecision() {
    if (!seleccionada || !decision || guardando) return;
    if (decision !== 'PUBLICADO' && !motivo.trim()) return;
    setGuardando(true);
    setError('');
    setMensaje('');
    try {
      await api<{ resena: { id: string; moderacion: EstadoModeracion } }>(
        `/admin/moderacion/resenas/${encodeURIComponent(seleccionada.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            estado: decision,
            ...(decision === 'PUBLICADO' ? {} : { motivo }),
          }),
        },
      );
      setDecision(null);
      if (await cargar()) setMensaje(`La reseña quedó ${ETIQUETA_ESTADO[decision].toLowerCase()}.`);
    } catch (causa) {
      setError(mensajeError(causa));
    } finally {
      setGuardando(false);
    }
  }

  const filtroActual = ESTADOS.find((estado) => estado.valor === filtro)?.etiqueta.toLowerCase();

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>VETO · PRUEBA DE DESARROLLO · HU-063</p>
            <h1>Moderación de reseñas</h1>
            <p>Revisa opiniones y controla su visibilidad pública.</p>
          </div>
          <span className={styles.adminBadge}>
            <span aria-hidden="true">✓</span> Equipo Veto
          </span>
        </header>

        {error && (
          <AlertBox title="No se pudo completar la operación" tone="error">
            {error}{' '}
            {error.startsWith('Inicia sesión') && (
              <Link className="text-action" href="/ingresar?returnTo=%2Fdev%2Fhu-063">
                Ingresar
              </Link>
            )}
          </AlertBox>
        )}
        {mensaje && (
          <AlertBox title="Decisión registrada" tone="success">
            {mensaje}
          </AlertBox>
        )}

        <section className={styles.panel} aria-label="Bandeja de moderación">
          <div className={styles.toolbar}>
            <div>
              <p className={styles.sectionLabel}>BANDEJA DE REVISIÓN</p>
              <h2>Reseñas de tutores</h2>
            </div>
            <div className={styles.toolbarActions}>
              <span className={styles.count}>
                {resenas.length} {resenas.length === 1 ? 'reseña' : 'reseñas'}
              </span>
              <VetoButton disabled={cargando} onClick={() => void cargar()} variant="secondary">
                Actualizar
              </VetoButton>
            </div>
          </div>

          <nav className={styles.filters} aria-label="Filtrar por moderación">
            {ESTADOS.map((estado) => (
              <button
                aria-pressed={filtro === estado.valor}
                className={filtro === estado.valor ? styles.filterActive : ''}
                key={estado.valor}
                onClick={() => setFiltro(estado.valor)}
                type="button"
              >
                {estado.etiqueta}
              </button>
            ))}
          </nav>

          <div className={styles.layout}>
            <aside className={styles.queue} aria-label={`Reseñas ${filtroActual}`}>
              {cargando ? (
                <p className={styles.status} aria-live="polite">
                  Cargando reseñas…
                </p>
              ) : error ? (
                <p className={styles.status}>La bandeja no está disponible.</p>
              ) : resenas.length === 0 ? (
                <div className={styles.emptyQueue}>
                  <span aria-hidden="true">✓</span>
                  <strong>No hay reseñas {filtroActual}</strong>
                  <p>Cuando haya contenido en este filtro, aparecerá aquí.</p>
                </div>
              ) : (
                <ul>
                  {resenas.map((resena) => (
                    <li key={resena.id}>
                      <button
                        aria-pressed={seleccionadaId === resena.id}
                        className={`${styles.queueItem}${seleccionadaId === resena.id ? ` ${styles.queueItemActive}` : ''}`}
                        onClick={() => {
                          setSeleccionadaId(resena.id);
                          setDecision(null);
                          setMotivo('');
                          setError('');
                        }}
                        type="button"
                      >
                        <span className={styles.queueTop}>
                          <strong>{resena.aliadoNombre}</strong>
                          <span
                            className={`${styles.state} ${styles[`state_${resena.moderacion}`]}`}
                          >
                            {ETIQUETA_ESTADO[resena.moderacion]}
                          </span>
                        </span>
                        <span
                          className={styles.queueStars}
                          aria-label={`${resena.calificacion} de 5 estrellas`}
                        >
                          {calificar(resena.calificacion)}
                        </span>
                        <small>{fecha(resena.creadaEn)}</small>
                        <span className={styles.queueComment}>
                          {resena.comentario || 'Sin comentario.'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>

            <section className={styles.detail} aria-live="polite" aria-label="Detalle de la reseña">
              {!seleccionada ? (
                <div className={styles.emptyDetail}>
                  <span aria-hidden="true">✎</span>
                  <h3>Selecciona una reseña</h3>
                  <p>Podrás revisar el comentario y tomar una decisión de moderación.</p>
                </div>
              ) : (
                <>
                  <div className={styles.reviewHeader}>
                    <div>
                      <p className={styles.sectionLabel}>RESEÑA PARA</p>
                      <h3>{seleccionada.aliadoNombre}</h3>
                    </div>
                    <span
                      className={`${styles.state} ${styles[`state_${seleccionada.moderacion}`]}`}
                    >
                      {ETIQUETA_ESTADO[seleccionada.moderacion]}
                    </span>
                  </div>
                  <div className={styles.reviewMeta}>
                    <span
                      className={styles.queueStars}
                      aria-label={`${seleccionada.calificacion} de 5 estrellas`}
                    >
                      {calificar(seleccionada.calificacion)}
                    </span>
                    <span>{fecha(seleccionada.creadaEn)}</span>
                  </div>
                  <blockquote className={styles.comment}>
                    {seleccionada.comentario || 'Esta reseña no incluye un comentario.'}
                  </blockquote>

                  {!decision ? (
                    <div className={styles.actions}>
                      {(['PUBLICADO', 'MARCADO', 'OCULTO'] as const).map((estado) => (
                        <button
                          className={`${styles.actionButton} ${styles[`action_${estado}`]}`}
                          disabled={seleccionada.moderacion === estado}
                          key={estado}
                          onClick={() => prepararDecision(estado)}
                          type="button"
                        >
                          {estado === 'PUBLICADO'
                            ? 'Publicar'
                            : estado === 'MARCADO'
                              ? 'Marcar para revisión'
                              : 'Ocultar'}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <form
                      className={styles.decisionForm}
                      onSubmit={(event) => {
                        event.preventDefault();
                        void guardarDecision();
                      }}
                    >
                      <h4>Confirmar: {ETIQUETA_ESTADO[decision]}</h4>
                      {decision !== 'PUBLICADO' && (
                        <label className={styles.reasonField}>
                          <span>
                            Motivo <strong>Obligatorio</strong>
                          </span>
                          <textarea
                            autoFocus
                            maxLength={500}
                            onChange={(event) => setMotivo(event.target.value)}
                            placeholder="Explica brevemente la decisión para dejarla registrada."
                            required
                            rows={4}
                            value={motivo}
                          />
                          <small>{motivo.length}/500 caracteres</small>
                        </label>
                      )}
                      <div className={styles.formActions}>
                        <VetoButton
                          disabled={guardando || (decision !== 'PUBLICADO' && !motivo.trim())}
                          loading={guardando}
                          type="submit"
                        >
                          Confirmar decisión
                        </VetoButton>
                        <VetoButton
                          disabled={guardando}
                          onClick={() => setDecision(null)}
                          variant="secondary"
                        >
                          Cancelar
                        </VetoButton>
                      </div>
                    </form>
                  )}
                  <p className={styles.auditNote}>
                    La decisión y su motivo se guardan en el registro de auditoría del sistema.
                  </p>
                </>
              )}
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
