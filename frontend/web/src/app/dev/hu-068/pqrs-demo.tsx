'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { PerfilUsuario } from '@veto/shared';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './pqrs-demo.module.css';

type FormularioPqrs = { asunto: string; descripcion: string };
const LIMITE = 500;

function describirError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Inicia sesión para enviar una PQRS.';
    if (error.status === 503) {
      return 'El correo de Equipo Veto no está disponible ahora. Tu mensaje no se envió; puedes intentarlo de nuevo.';
    }
    return error.message;
  }
  return 'No pudimos enviar tu mensaje. No se confirmó el envío; revisa tu conexión e inténtalo de nuevo.';
}

export default function Hu068PqrsDemo() {
  const [usuario, setUsuario] = useState<Pick<PerfilUsuario, 'nombre' | 'correo'> | null>(null);
  const [formulario, setFormulario] = useState<FormularioPqrs>({ asunto: '', descripcion: '' });
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');

  const cargarUsuario = useCallback(async () => {
    setCargandoPerfil(true);
    setError('');
    try {
      const resultado = await api<{ usuario: PerfilUsuario }>('/identidad/me');
      setUsuario({ nombre: resultado.usuario.nombre, correo: resultado.usuario.correo });
    } catch (causa) {
      setUsuario(null);
      setError(describirError(causa));
    } finally {
      setCargandoPerfil(false);
    }
  }, []);

  useEffect(() => {
    void cargarUsuario();
  }, [cargarUsuario]);

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    setError('');
    setConfirmacion('');
    const asunto = formulario.asunto.trim();
    const descripcion = formulario.descripcion.trim();
    if (!asunto || !descripcion) {
      setError('Escribe un asunto y una descripción antes de enviar.');
      return;
    }

    setEnviando(true);
    try {
      const resultado = await api<{ confirmacion: string }>('/pqrs', {
        method: 'POST',
        body: JSON.stringify({ asunto, descripcion }),
      });
      setConfirmacion(
        `${resultado.confirmacion}. Esto confirma que el servicio de correo aceptó el mensaje; no garantiza su lectura o entrega final.`,
      );
      setFormulario({ asunto: '', descripcion: '' });
    } catch (causa) {
      setError(describirError(causa));
    } finally {
      setEnviando(false);
    }
  }

  const sinSesion = error.startsWith('Inicia sesión');

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>VETO · PRUEBA DE DESARROLLO · HU-068</p>
          <h1>¿Cómo podemos ayudarte?</h1>
          <p>
            Envíanos una petición, queja, reclamo o sugerencia. Equipo Veto te responderá por correo
            para que puedas continuar la conversación desde allí.
          </p>
        </header>

        <section className={styles.card} aria-labelledby="pqrs-title">
          <div className={styles.intro}>
            <span className={styles.icon} aria-hidden="true">
              ✉
            </span>
            <div>
              <h2 id="pqrs-title">Escríbenos</h2>
              <p>Cuéntanos qué ocurrió o qué necesitas. Los dos campos son obligatorios.</p>
            </div>
          </div>

          {cargandoPerfil ? (
            <div className={styles.loading} role="status">
              Verificando tu sesión…
            </div>
          ) : !usuario ? (
            <div className={styles.authPrompt}>
              {error && (
                <AlertBox title="Necesitas iniciar sesión" tone="info">
                  {error}
                </AlertBox>
              )}
              <p>Inicia sesión para que podamos identificarte y responderte a tu correo.</p>
              <Link
                className="veto-button veto-button--primary"
                href="/ingresar?returnTo=%2Fdev%2Fhu-068"
              >
                Ingresar
              </Link>
              {!sinSesion && error && (
                <button
                  className={styles.retryLink}
                  onClick={() => void cargarUsuario()}
                  type="button"
                >
                  Reintentar
                </button>
              )}
            </div>
          ) : (
            <>
              <div className={styles.identity}>
                <span className={styles.identityIcon} aria-hidden="true">
                  {usuario.nombre.trim().charAt(0).toLocaleUpperCase('es-CO') || 'U'}
                </span>
                <div>
                  <span className={styles.identityLabel}>Te responderemos a</span>
                  <strong>{usuario.nombre}</strong>
                  <span>{usuario.correo}</span>
                </div>
                <span className={styles.verified}>Cuenta verificada</span>
              </div>

              {error && (
                <AlertBox title="No se envió tu mensaje" tone="error">
                  {error}
                </AlertBox>
              )}
              {confirmacion && (
                <AlertBox title="Mensaje aceptado para envío" tone="success">
                  {confirmacion}
                </AlertBox>
              )}

              <form className={styles.form} onSubmit={enviar}>
                <label className={styles.field} htmlFor="pqrs-asunto">
                  <span>
                    Asunto <strong>Obligatorio</strong>
                  </span>
                  <input
                    autoComplete="off"
                    id="pqrs-asunto"
                    maxLength={LIMITE}
                    onChange={(event) => {
                      setFormulario((actual) => ({ ...actual, asunto: event.target.value }));
                      setError('');
                      setConfirmacion('');
                    }}
                    placeholder="Resume tu petición, queja, reclamo o sugerencia"
                    required
                    value={formulario.asunto}
                  />
                  <small>
                    {formulario.asunto.length}/{LIMITE} caracteres
                  </small>
                </label>

                <label className={styles.field} htmlFor="pqrs-descripcion">
                  <span>
                    Descripción <strong>Obligatorio</strong>
                  </span>
                  <textarea
                    id="pqrs-descripcion"
                    maxLength={LIMITE}
                    onChange={(event) => {
                      setFormulario((actual) => ({ ...actual, descripcion: event.target.value }));
                      setError('');
                      setConfirmacion('');
                    }}
                    placeholder="Danos los detalles necesarios para entender cómo podemos ayudarte."
                    required
                    rows={6}
                    value={formulario.descripcion}
                  />
                  <small>
                    {formulario.descripcion.length}/{LIMITE} caracteres
                  </small>
                </label>

                <div className={styles.submitRow}>
                  <p>Tu mensaje llegará al equipo de soporte y podrás responder desde tu correo.</p>
                  <VetoButton
                    disabled={
                      enviando || !formulario.asunto.trim() || !formulario.descripcion.trim()
                    }
                    loading={enviando}
                    type="submit"
                  >
                    Enviar PQRS
                  </VetoButton>
                </div>
              </form>
            </>
          )}
        </section>

        <p className={styles.note}>
          Esta página no crea un radicado ni una bandeja de seguimiento en Veto. La conversación
          continúa en el hilo de correo con Equipo Veto.
        </p>
      </div>
    </main>
  );
}
