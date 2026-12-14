'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import styles from './ResenaCitaAction.module.css';

type Resena = { calificacion: number; comentario: string | null };
type EstadoResena = { elegible: boolean; resena: Resena | null };

/** Acción para una cita finalizada: consulta el servidor antes de ofrecer crear o editar. */
export function ResenaCitaAction({ citaId }: { citaId: string }) {
  const [estado, setEstado] = useState<EstadoResena | null>(null);
  const [cargando, setCargando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [calificacion, setCalificacion] = useState(5);
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const consultar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const resultado = await api<EstadoResena>(`/citas/${encodeURIComponent(citaId)}/resenas/me`);
      setEstado(resultado);
      setCalificacion(resultado.resena?.calificacion ?? 5);
      setComentario(resultado.resena?.comentario ?? '');
    } catch (causa) {
      setEstado(null);
      setError(causa instanceof ApiError ? causa.message : 'No pudimos consultar tu reseña.');
    } finally {
      setCargando(false);
    }
  }, [citaId]);

  useEffect(() => {
    void consultar();
  }, [consultar]);

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!estado?.elegible || comentario.length > 500) return;
    setCargando(true);
    setError('');
    setMensaje('');
    try {
      const editarExistente = Boolean(estado.resena);
      const resultado = await api<{ resena: Resena }>(
        `/citas/${encodeURIComponent(citaId)}/resenas${editarExistente ? '/me' : ''}`,
        {
          method: editarExistente ? 'PATCH' : 'POST',
          body: JSON.stringify({ calificacion, comentario }),
        },
      );
      setEstado({ elegible: true, resena: resultado.resena });
      setMensaje(editarExistente ? 'Reseña actualizada.' : 'Reseña publicada.');
      setEditando(false);
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No pudimos guardar la reseña.');
    } finally {
      setCargando(false);
    }
  }

  if (cargando && !estado)
    return (
      <span className={styles.status} aria-live="polite">
        Comprobando reseña…
      </span>
    );
  if (error && !estado) {
    return (
      <div className={styles.action}>
        <span className={styles.error} role="alert">
          No se pudo comprobar si ya reseñaste.
        </span>
        <button className={styles.retry} onClick={() => void consultar()} type="button">
          Reintentar
        </button>
      </div>
    );
  }
  if (!estado?.elegible) return null;

  return (
    <div className={styles.action}>
      {mensaje && (
        <span className={styles.success} role="status">
          {mensaje}
        </span>
      )}
      {!editando ? (
        <VetoButton
          disabled={cargando}
          onClick={() => {
            setMensaje('');
            setError('');
            setEditando(true);
          }}
          variant="secondary"
        >
          {estado.resena ? 'Editar reseña' : 'Dejar reseña'}
        </VetoButton>
      ) : (
        <form className={styles.editor} onSubmit={(event) => void guardar(event)}>
          <fieldset className={styles.rating}>
            <legend>Tu calificación</legend>
            <div className={styles.stars}>
              {[1, 2, 3, 4, 5].map((estrella) => (
                <button
                  aria-label={`${estrella} ${estrella === 1 ? 'estrella' : 'estrellas'}`}
                  aria-pressed={calificacion === estrella}
                  className={`${styles.star}${estrella <= calificacion ? ` ${styles.selected}` : ''}`}
                  key={estrella}
                  onClick={() => setCalificacion(estrella)}
                  type="button"
                >
                  {estrella <= calificacion ? '★' : '☆'}
                </button>
              ))}
              <span className={styles.ratingText}>{calificacion} de 5</span>
            </div>
          </fieldset>
          <label className={styles.comment}>
            <span>Comentario (opcional)</span>
            <textarea
              maxLength={500}
              onChange={(event) => setComentario(event.target.value)}
              rows={3}
              value={comentario}
            />
            <small>{comentario.length}/500</small>
          </label>
          {error && (
            <AlertBox title="No pudimos guardar la reseña" tone="error">
              {error}
            </AlertBox>
          )}
          <div className={styles.buttons}>
            <VetoButton disabled={comentario.length > 500} loading={cargando} type="submit">
              {estado.resena ? 'Guardar cambios' : 'Publicar reseña'}
            </VetoButton>
            <VetoButton disabled={cargando} onClick={() => setEditando(false)} variant="secondary">
              Cancelar
            </VetoButton>
          </div>
        </form>
      )}
    </div>
  );
}
