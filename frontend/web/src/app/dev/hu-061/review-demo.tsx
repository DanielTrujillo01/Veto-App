'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CitaDetalle } from '@veto/shared';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { fechaLarga } from '@/lib/fechas';
import styles from './review-demo.module.css';

type Resena = {
  calificacion: number;
  comentario: string | null;
  tutorNombre?: string;
  creadaEn?: string;
};
type EstadoResena = { elegible: boolean; resena: Resena | null };
type ResumenAliado = {
  cantidadResenas: number;
  promedio: number | null;
  resenas: Resena[];
};
type Aliado = { id: string; nombre: string; descripcion: string | null; tipo: string };

function Estrellas({
  valor,
  interactivo = false,
  onChange,
}: {
  valor: number;
  interactivo?: boolean;
  onChange?: (valor: number) => void;
}) {
  return (
    <div className={styles.stars} aria-label={`${valor} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((estrella) =>
        interactivo ? (
          <button
            aria-label={`${estrella} ${estrella === 1 ? 'estrella' : 'estrellas'}`}
            aria-pressed={valor === estrella}
            className={`${styles.starButton}${estrella <= valor ? ` ${styles.starActive}` : ''}`}
            key={estrella}
            onClick={() => onChange?.(estrella)}
            type="button"
          >
            {estrella <= valor ? '★' : '☆'}
          </button>
        ) : (
          <span
            aria-hidden="true"
            className={estrella <= valor ? styles.starActive : ''}
            key={estrella}
          >
            {estrella <= valor ? '★' : '☆'}
          </span>
        ),
      )}
      {interactivo && <span className={styles.starHint}>{valor} de 5</span>}
    </div>
  );
}

/** Demo manual de reseñas: la persona elige citas e instituciones por su nombre, nunca por UUID. */
export function Hu061ReviewDemo() {
  const [citas, setCitas] = useState<CitaDetalle[]>([]);
  const [aliados, setAliados] = useState<Aliado[]>([]);
  const [publicas, setPublicas] = useState<Record<string, ResumenAliado>>({});
  const [citaSeleccionada, setCitaSeleccionada] = useState('');
  const [estado, setEstado] = useState<EstadoResena | null>(null);
  const [calificacion, setCalificacion] = useState(5);
  const [comentario, setComentario] = useState('');
  const [cargando, setCargando] = useState(true);
  const [cargandoEstado, setCargandoEstado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [errorPublicas, setErrorPublicas] = useState('');
  const [mensaje, setMensaje] = useState('');

  const cargarResenasPublicas = useCallback(async (lista: Aliado[]) => {
    setErrorPublicas('');
    const resultados = await Promise.allSettled(
      lista.map(
        async (aliado) =>
          [
            aliado.id,
            await api<ResumenAliado>(`/aliados/${encodeURIComponent(aliado.id)}/resenas`),
          ] as const,
      ),
    );
    const mapa: Record<string, ResumenAliado> = {};
    resultados.forEach((resultado) => {
      if (resultado.status === 'fulfilled') mapa[resultado.value[0]] = resultado.value[1];
    });
    setPublicas(mapa);
    if (resultados.some((resultado) => resultado.status === 'rejected')) {
      setErrorPublicas('No pudimos cargar algunas reseñas. Puedes volver a intentarlo.');
    }
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [listaCitas, listaAliados] = await Promise.all([
        api<CitaDetalle[]>('/citas/mis-citas'),
        api<Aliado[]>('/resenas/aliados'),
      ]);
      setCitas(listaCitas);
      setAliados(listaAliados);
      void cargarResenasPublicas(listaAliados);
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar la información.');
    } finally {
      setCargando(false);
    }
  }, [cargarResenasPublicas]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function seleccionarCita(citaId: string) {
    setCitaSeleccionada(citaId);
    setEstado(null);
    setError('');
    setMensaje('');
    if (!citaId) return;
    setCargandoEstado(true);
    try {
      const resultado = await api<EstadoResena>(`/citas/${encodeURIComponent(citaId)}/resenas/me`);
      setEstado(resultado);
      setCalificacion(resultado.resena?.calificacion ?? 5);
      setComentario(resultado.resena?.comentario ?? '');
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No pudimos consultar esta cita.');
    } finally {
      setCargandoEstado(false);
    }
  }

  async function guardar() {
    if (!estado?.elegible || comentario.length > 500) return;
    setGuardando(true);
    setError('');
    setMensaje('');
    try {
      const ruta = `/citas/${encodeURIComponent(citaSeleccionada)}/resenas${estado.resena ? '/me' : ''}`;
      const respuesta = await api<{ resena: Resena }>(ruta, {
        method: estado.resena ? 'PATCH' : 'POST',
        body: JSON.stringify({ calificacion, comentario }),
      });
      setEstado({ elegible: true, resena: respuesta.resena });
      setMensaje(estado.resena ? 'Tu reseña se actualizó.' : 'Tu reseña se publicó.');
      void cargarResenasPublicas(aliados);
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No se pudo guardar la reseña.');
    } finally {
      setGuardando(false);
    }
  }

  const citasFinalizadas = citas.filter((cita) => cita.estado === 'FINALIZADA');

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <p className={styles.eyebrow}>VETO · EXPERIENCIAS DE LA COMUNIDAD</p>
        <h1>Reseñas</h1>
        <p>Comparte cómo fue tu atención y conoce las experiencias de otros tutores.</p>
      </header>

      {error && (
        <AlertBox title="No se pudo completar la operación" tone="error">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      )}

      <section className={styles.card} aria-labelledby="escribir-resena">
        <p className={styles.sectionLabel}>TU EXPERIENCIA</p>
        <h2 id="escribir-resena">Califica una atención</h2>
        <p className={styles.muted}>Elige una cita finalizada de tu historial.</p>
        {cargando ? (
          <p aria-live="polite">Cargando tus citas…</p>
        ) : citasFinalizadas.length === 0 ? (
          <AlertBox title="Todavía no tienes citas finalizadas" tone="info">
            Cuando completes una atención, podrás contar cómo te fue.
          </AlertBox>
        ) : (
          <label className={styles.field} htmlFor="hu061-cita">
            <span>Atención</span>
            <select
              id="hu061-cita"
              onChange={(event) => void seleccionarCita(event.target.value)}
              value={citaSeleccionada}
            >
              <option value="">Selecciona una cita</option>
              {citasFinalizadas.map((cita) => (
                <option key={cita.id} value={cita.id}>
                  {cita.aliado.nombre} · {cita.servicio.nombre} · {fechaLarga(cita.inicio)}
                </option>
              ))}
            </select>
          </label>
        )}

        {cargandoEstado && <p aria-live="polite">Consultando tu reseña…</p>}
        {estado && !estado.elegible && (
          <AlertBox title="Esta cita no se puede reseñar" tone="info">
            Solo puedes calificar una cita finalizada.
          </AlertBox>
        )}
        {estado?.elegible && (
          <form
            className={styles.review}
            onSubmit={(event) => {
              event.preventDefault();
              void guardar();
            }}
          >
            <h3>{estado.resena ? 'Tu reseña' : '¿Cómo fue la atención?'}</h3>
            <span className={styles.label}>Calificación</span>
            <Estrellas interactivo onChange={setCalificacion} valor={calificacion} />
            <label className={styles.field} htmlFor="hu061-comentario">
              <span>Cuéntales a otros tutores (opcional)</span>
              <textarea
                id="hu061-comentario"
                maxLength={500}
                onChange={(event) => setComentario(event.target.value)}
                placeholder="¿Qué te gustó de la atención?"
                rows={4}
                value={comentario}
              />
              <small className={styles.counter}>{comentario.length}/500</small>
            </label>
            {mensaje && (
              <AlertBox title="Listo" tone="success">
                {mensaje}
              </AlertBox>
            )}
            <VetoButton disabled={comentario.length > 500} loading={guardando} type="submit">
              {estado.resena ? 'Guardar cambios' : 'Publicar reseña'}
            </VetoButton>
          </form>
        )}
      </section>

      <section className={styles.discover} aria-labelledby="resenas-aliados">
        <div className={styles.discoverHeading}>
          <div>
            <p className={styles.sectionLabel}>ANTES DE ELEGIR</p>
            <h2 id="resenas-aliados">Lo que cuentan otros tutores</h2>
            <p className={styles.muted}>Calificaciones y reseñas publicadas de aliados.</p>
          </div>
          <VetoButton onClick={() => void cargarResenasPublicas(aliados)} variant="secondary">
            Actualizar
          </VetoButton>
        </div>
        {errorPublicas && (
          <AlertBox title="Reseñas incompletas" tone="error">
            {errorPublicas}
          </AlertBox>
        )}
        {cargando ? (
          <p aria-live="polite">Cargando aliados…</p>
        ) : aliados.length === 0 ? (
          <p className={styles.muted}>No hay aliados para mostrar en este momento.</p>
        ) : (
          <div className={styles.clinicGrid}>
            {aliados.map((aliado) => {
              const resumen = publicas[aliado.id];
              return (
                <article className={styles.clinicCard} key={aliado.id}>
                  <div className={styles.clinicTop}>
                    <div>
                      <h3>{aliado.nombre}</h3>
                      <p>{aliado.descripcion}</p>
                      <small className={styles.allyType}>{aliado.tipo.replaceAll('_', ' ')}</small>
                    </div>
                    {resumen && (
                      <div className={styles.summary}>
                        <strong>{resumen.promedio?.toFixed(1) ?? '—'}</strong>
                        <Estrellas valor={Math.round(resumen.promedio ?? 0)} />
                        <small>{resumen.cantidadResenas} reseñas</small>
                      </div>
                    )}
                  </div>
                  {!resumen ? (
                    <p className={styles.muted}>Cargando reseñas…</p>
                  ) : resumen.resenas.length === 0 ? (
                    <p className={styles.emptyReviews}>Aún no hay reseñas publicadas.</p>
                  ) : (
                    <ul className={styles.reviewList}>
                      {resumen.resenas.map((resena, indice) => (
                        <li key={`${resena.tutorNombre}-${resena.creadaEn ?? indice}`}>
                          <div className={styles.reviewAuthor}>
                            <span className={styles.avatar} aria-hidden="true">
                              {resena.tutorNombre?.slice(0, 1).toUpperCase() ?? 'T'}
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
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
