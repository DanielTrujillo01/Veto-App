'use client';

/**
 * HU-090 · Formulario de adopción por pasos (datos personales → hogar → experiencia → motivación).
 *
 * API:
 *   GET  /adopciones/:mascotaId                         → MascotaAdopcionPublica
 *   GET  /adopciones/:mascotaId/solicitud               → borrador o null (409 si ya hay una activa)
 *   PUT  /adopciones/:mascotaId/solicitud/pasos/:paso   → guarda las respuestas validadas del paso
 *   POST /adopciones/:mascotaId/solicitud               → envía la solicitud (HU-095 manda el correo)
 *
 * Cada paso se valida con el mismo esquema de @veto/shared antes de avanzar y se guarda en la API,
 * así que al regresar o recargar no se pierde lo escrito. Los datos personales vacíos los completa
 * la API con el perfil del tutor.
 *
 * Diseño: la cabecera de la reserva (booking-hero con las formas de la marca), las huellas de los
 * pasos (paw-steps) y los campos de siempre (field, control, choice-card). Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  datosPersonalesSolicitudSchema,
  experienciaSolicitudSchema,
  hogarSolicitudSchema,
  PASOS_SOLICITUD_ADOPCION,
  type BorradorSolicitudAdopcion,
  type MascotaAdopcionPublica,
  type PasoSolicitudAdopcion,
  type SolicitudAdopcionCreada,
} from '@veto/shared';
import { HuellaPaso } from '@/components/ui/iconos';
import {
  AlertBox,
  CelularField,
  formatearCelular,
  VetoButton,
} from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { siNo } from '@/lib/adopcion';
import { erroresPorCampo } from '@/lib/errores';

const TITULOS: Record<PasoSolicitudAdopcion | 'enviar', string> = {
  'datos-personales': 'Tus datos',
  hogar: 'Tu hogar',
  experiencia: 'Tu experiencia',
  motivacion: 'Por qué adoptar',
  enviar: 'Revisar y enviar',
};
const ORDEN = [...PASOS_SOLICITUD_ADOPCION, 'enviar'] as const;
type Paso = (typeof ORDEN)[number];

const VIVIENDAS = ['Casa', 'Apartamento', 'Finca', 'Habitación', 'Otra'];
const MOTIVACION_MAX = 2000;

type Formulario = {
  nombreCompleto: string;
  telefono: string;
  cedula: string;
  direccion: string;
  tipoVivienda: string;
  esPropia: boolean | null;
  permiteMascotas: boolean | null;
  tieneJardin: boolean | null;
  personasEnCasa: string;
  alergicosEnCasa: boolean | null;
  haTenidoMascotasAntes: boolean | null;
  tieneMascotasActualmente: boolean | null;
  descripcionMascotasActuales: string;
  experienciaConAnimalesEspeciales: string;
  motivacion: string;
};

/**
 * Los esquemas compartidos dejan algunos mensajes por defecto de Zod (en inglés) para respuestas
 * sin marcar; aquí se reemplazan por textos claros para el tutor.
 */
function mensajesClaros(errores: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errores).map(([campo, mensaje]) => {
      if (campo === 'personasEnCasa')
        return [campo, 'Indica cuántas personas viven en casa (1 a 100).'];
      if (/^(Invalid|Too|Expected)/i.test(mensaje)) {
        return [
          campo,
          campo.startsWith('descripcion') || campo.startsWith('experiencia')
            ? 'Revisa este campo.'
            : 'Elige Sí o No.',
        ];
      }
      return [campo, mensaje];
    }),
  );
}

function desdeBorrador(borrador: BorradorSolicitudAdopcion | null): Formulario {
  return {
    nombreCompleto: borrador?.datosPersonales?.nombreCompleto ?? '',
    telefono: borrador?.datosPersonales?.telefono ?? '',
    cedula: borrador?.datosPersonales?.cedula ?? '',
    direccion: borrador?.datosPersonales?.direccion ?? '',
    tipoVivienda: borrador?.hogar?.tipoVivienda ?? '',
    esPropia: borrador?.hogar?.esPropia ?? null,
    permiteMascotas: borrador?.hogar?.permiteMascotas ?? null,
    tieneJardin: borrador?.hogar?.tieneJardin ?? null,
    personasEnCasa: borrador?.hogar ? String(borrador.hogar.personasEnCasa) : '',
    alergicosEnCasa: borrador?.hogar?.alergicosEnCasa ?? null,
    haTenidoMascotasAntes: borrador?.experiencia?.haTenidoMascotasAntes ?? null,
    tieneMascotasActualmente: borrador?.experiencia?.tieneMascotasActualmente ?? null,
    descripcionMascotasActuales: borrador?.experiencia?.descripcionMascotasActuales ?? '',
    experienciaConAnimalesEspeciales: borrador?.experiencia?.experienciaConAnimalesEspeciales ?? '',
    motivacion: borrador?.motivacion ?? '',
  };
}

/** Pregunta de sí/no con dos choice-card, como el sexo de la mascota. */
function SiNo({
  nombre,
  pregunta,
  valor,
  error,
  onCambio,
}: {
  nombre: string;
  pregunta: string;
  valor: boolean | null;
  error?: string;
  onCambio: (valor: boolean) => void;
}) {
  return (
    <fieldset className="booking-fieldset">
      <legend>{pregunta} *</legend>
      <div className="choice-row choice-row--compact">
        {[true, false].map((opcion) => (
          <label
            className={`choice-card${valor === opcion ? ' is-selected' : ''}`}
            key={String(opcion)}
          >
            <input
              checked={valor === opcion}
              name={nombre}
              onChange={() => onCambio(opcion)}
              type="radio"
            />
            {siNo(opcion)}
          </label>
        ))}
      </div>
      {error && <small className="field-error">{error}</small>}
    </fieldset>
  );
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'no-tutor' }
  | { tipo: 'no-disponible' }
  | { tipo: 'activa' }
  | { tipo: 'enviada'; solicitud: SolicitudAdopcionCreada; mascota: MascotaAdopcionPublica }
  | { tipo: 'listo'; mascota: MascotaAdopcionPublica };

export function SolicitudAdopcion({ mascotaId }: { mascotaId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [paso, setPaso] = useState<Paso>('datos-personales');
  const [alcanzado, setAlcanzado] = useState(0);
  const [formulario, setFormulario] = useState<Formulario>(desdeBorrador(null));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setEstado({ tipo: 'cargando' });
    try {
      const mascota = await api<MascotaAdopcionPublica>(`/adopciones/${mascotaId}`);
      const borrador = await api<BorradorSolicitudAdopcion | null>(
        `/adopciones/${mascotaId}/solicitud`,
      );
      setFormulario(desdeBorrador(borrador));
      const siguiente = borrador?.siguientePaso ?? 'datos-personales';
      setPaso(siguiente);
      setAlcanzado(ORDEN.indexOf(siguiente));
      setEstado({ tipo: 'listo', mascota });
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401)
        return setEstado({ tipo: 'sin-sesion' });
      if (causa instanceof ApiError && causa.status === 403) return setEstado({ tipo: 'no-tutor' });
      if (causa instanceof ApiError && causa.status === 409) return setEstado({ tipo: 'activa' });
      if (causa instanceof ApiError && [400, 404].includes(causa.status)) {
        return setEstado({ tipo: 'no-disponible' });
      }
      setEstado({ tipo: 'error' });
    }
  }, [mascotaId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) =>
    setFormulario((actual) => ({ ...actual, [campo]: valor }));

  /** Respuestas del paso, validadas con el esquema compartido; null si hay errores. */
  function respuestasDe(actual: PasoSolicitudAdopcion): unknown | null {
    const f = formulario;
    if (actual === 'datos-personales') {
      const datos = Object.fromEntries(
        Object.entries({
          nombreCompleto: f.nombreCompleto,
          telefono: f.telefono,
          cedula: f.cedula,
          direccion: f.direccion,
        }).filter(([, valor]) => valor.trim() !== ''),
      );
      const resultado = datosPersonalesSolicitudSchema.safeParse(datos);
      if (!resultado.success)
        return (setErrores(mensajesClaros(erroresPorCampo(resultado.error))), null);
      return resultado.data;
    }
    if (actual === 'hogar') {
      const resultado = hogarSolicitudSchema.safeParse({
        tipoVivienda: f.tipoVivienda,
        esPropia: f.esPropia ?? undefined,
        permiteMascotas: f.permiteMascotas ?? undefined,
        tieneJardin: f.tieneJardin ?? undefined,
        personasEnCasa: f.personasEnCasa === '' ? undefined : Number(f.personasEnCasa),
        alergicosEnCasa: f.alergicosEnCasa ?? undefined,
      });
      if (!resultado.success)
        return (setErrores(mensajesClaros(erroresPorCampo(resultado.error))), null);
      return resultado.data;
    }
    if (actual === 'experiencia') {
      const resultado = experienciaSolicitudSchema.safeParse({
        haTenidoMascotasAntes: f.haTenidoMascotasAntes ?? undefined,
        tieneMascotasActualmente: f.tieneMascotasActualmente ?? undefined,
        descripcionMascotasActuales: f.tieneMascotasActualmente
          ? f.descripcionMascotasActuales.trim() || null
          : null,
        experienciaConAnimalesEspeciales: f.experienciaConAnimalesEspeciales.trim() || null,
      });
      if (!resultado.success)
        return (setErrores(mensajesClaros(erroresPorCampo(resultado.error))), null);
      return resultado.data;
    }
    const motivacion = f.motivacion.trim();
    if (motivacion.length < 10) {
      setErrores({ motivacion: 'Explica por qué quieres adoptar (mínimo 10 caracteres)' });
      return null;
    }
    return { motivacion };
  }

  function irA(destino: Paso) {
    setErrores({});
    setPaso(destino);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (paso === 'enviar') return void enviar();
    setErrores({});
    const respuestas = respuestasDe(paso);
    if (respuestas === null) return;
    setGuardando(true);
    try {
      const borrador = await api<BorradorSolicitudAdopcion>(
        `/adopciones/${mascotaId}/solicitud/pasos/${paso}`,
        { method: 'PUT', body: JSON.stringify(respuestas) },
      );
      setFormulario(desdeBorrador(borrador));
      const siguiente = ORDEN[ORDEN.indexOf(paso) + 1];
      setAlcanzado((actual) => Math.max(actual, ORDEN.indexOf(siguiente)));
      irA(siguiente);
    } catch (causa) {
      if (causa instanceof ApiError && Object.keys(causa.fieldErrors).length) {
        setErrores({ ...causa.fieldErrors, general: causa.message });
      } else {
        setErrores({
          general: causa instanceof ApiError ? causa.message : 'No pudimos guardar este paso.',
        });
      }
    } finally {
      setGuardando(false);
    }
  }

  async function enviar() {
    if (estado.tipo !== 'listo') return;
    setGuardando(true);
    setErrores({});
    try {
      const solicitud = await api<SolicitudAdopcionCreada>(`/adopciones/${mascotaId}/solicitud`, {
        method: 'POST',
      });
      setEstado({ tipo: 'enviada', solicitud, mascota: estado.mascota });
    } catch (causa) {
      setErrores({
        general: causa instanceof ApiError ? causa.message : 'No pudimos enviar tu solicitud.',
      });
    } finally {
      setGuardando(false);
    }
  }

  const volverAFicha = (
    <Link className="text-action" href={`/adopcion/${mascotaId}`}>
      ← Volver a la ficha
    </Link>
  );

  if (estado.tipo === 'cargando') {
    return (
      <div className="clinic-profile" aria-busy="true" aria-label="Cargando formulario">
        <span className="skeleton service-card-skeleton" />
        <span className="skeleton service-card-skeleton" />
      </div>
    );
  }
  if (estado.tipo !== 'listo' && estado.tipo !== 'enviada') {
    const avisos: Record<string, { titulo: string; cuerpo: ReactNode; tono: 'info' | 'error' }> = {
      'sin-sesion': {
        titulo: 'Inicia sesión para solicitar la adopción',
        tono: 'info',
        cuerpo: (
          <Link
            className="text-action"
            href={`/ingresar?returnTo=${encodeURIComponent(`/adopcion/${mascotaId}/solicitud`)}`}
          >
            Ingresar
          </Link>
        ),
      },
      'no-tutor': {
        titulo: 'Solo las cuentas de tutor pueden adoptar',
        tono: 'info',
        cuerpo: 'Ingresa con tu cuenta personal de tutor para enviar la solicitud.',
      },
      'no-disponible': {
        titulo: 'Esta mascota ya no recibe solicitudes',
        tono: 'info',
        cuerpo: (
          <Link className="text-action" href="/adopcion">
            Ver otras mascotas en adopción
          </Link>
        ),
      },
      activa: {
        titulo: 'Ya tienes una solicitud activa para esta mascota',
        tono: 'info',
        cuerpo: (
          <Link className="text-action" href="/adopcion/mis-solicitudes">
            Ver el estado de mis solicitudes
          </Link>
        ),
      },
      error: {
        titulo: 'No pudimos cargar el formulario',
        tono: 'error',
        cuerpo: (
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        ),
      },
    };
    const aviso = avisos[estado.tipo];
    return (
      <div className="clinic-profile">
        {volverAFicha}
        <AlertBox title={aviso.titulo} tone={aviso.tono}>
          {aviso.cuerpo}
        </AlertBox>
      </div>
    );
  }

  const { mascota } = estado;

  if (estado.tipo === 'enviada') {
    return (
      <div className="clinic-profile">
        <div className="empty-state catalog-empty">
          <span className="empty-state__illustration" aria-hidden="true">
            ♡
          </span>
          <h1>¡Enviamos tu solicitud para adoptar a {mascota.nombre}!</h1>
          <p>
            La fundación la revisará y te avisaremos cada cambio. Te enviamos un correo de
            confirmación con la referencia #{estado.solicitud.id.slice(0, 8).toUpperCase()}.
          </p>
          <div className="form-actions">
            <Link className="veto-button veto-button--secondary" href="/adopcion">
              Seguir explorando
            </Link>
            <Link className="veto-button veto-button--primary" href="/adopcion/mis-solicitudes">
              Ver mis solicitudes
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const indice = ORDEN.indexOf(paso);
  const f = formulario;
  const usadosMotivacion = [...f.motivacion.trim()].length;

  return (
    <div className="workspace-page booking-page">
      <header className="booking-hero">
        <span aria-hidden="true" className="booking-hero__shape booking-hero__shape--burgundy" />
        <span aria-hidden="true" className="booking-hero__shape booking-hero__shape--peach" />
        <span aria-hidden="true" className="booking-hero__shape booking-hero__shape--sage" />
        <span aria-hidden="true" className="booking-hero__shape booking-hero__shape--miel" />
        <div className="booking-hero__copy">
          <p className="eyebrow eyebrow--dark">SOLICITUD DE ADOPCIÓN</p>
          <h1>Quiero adoptar a {mascota.nombre}</h1>
          <ul aria-label="Mascota" className="booking-hero__tags">
            <li className="is-main">{mascota.nombre}</li>
            <li>{mascota.especie}</li>
            <li>{mascota.ubicacion}</li>
          </ul>
        </div>
        <div className="booking-hero__steps">
          <nav aria-label="Pasos de la solicitud">
            <ol className="recovery-steps paw-steps">
              {ORDEN.map((nombre, posicion) => {
                const navegable = posicion <= alcanzado && posicion !== indice;
                const contenido = (
                  <>
                    <HuellaPaso hecho={posicion < alcanzado} numero={posicion + 1} />
                    <small>{TITULOS[nombre]}</small>
                  </>
                );
                return (
                  <li
                    className={
                      posicion === indice ? 'is-active' : posicion < alcanzado ? 'is-complete' : ''
                    }
                    key={nombre}
                  >
                    {navegable ? (
                      <button className="text-action" onClick={() => irA(nombre)} type="button">
                        {contenido}
                      </button>
                    ) : (
                      <span aria-current={posicion === indice ? 'step' : undefined}>
                        {contenido}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </header>

      <form className="booking-form" noValidate onSubmit={continuar}>
        <h2>
          Paso {indice + 1} de {ORDEN.length} · {TITULOS[paso]}
        </h2>

        {paso === 'datos-personales' && (
          <>
            <p className="field__hint">
              Si dejas un campo vacío, usamos el dato de tu perfil de Veto. La fundación solo los
              verá cuando envíes la solicitud.
            </p>
            <label className="field">
              <span>Nombre completo</span>
              <input
                className={`control${errores.nombreCompleto ? ' control--error' : ''}`}
                maxLength={120}
                onChange={(e) => cambiar('nombreCompleto', e.target.value)}
                value={f.nombreCompleto}
              />
              {errores.nombreCompleto && (
                <small className="field-error">{errores.nombreCompleto}</small>
              )}
            </label>
            <CelularField
              error={errores.telefono}
              id="solicitud-telefono"
              label="Celular"
              onChange={(valor) => cambiar('telefono', valor)}
              value={f.telefono}
            />
            <label className="field">
              <span>Cédula</span>
              <input
                className={`control${errores.cedula ? ' control--error' : ''}`}
                inputMode="numeric"
                maxLength={20}
                onChange={(e) => cambiar('cedula', e.target.value)}
                value={f.cedula}
              />
              {errores.cedula && <small className="field-error">{errores.cedula}</small>}
            </label>
            <label className="field">
              <span>Dirección de tu hogar *</span>
              <input
                autoComplete="street-address"
                className={`control${errores.direccion ? ' control--error' : ''}`}
                maxLength={250}
                onChange={(e) => cambiar('direccion', e.target.value)}
                placeholder="Calle, número, barrio y ciudad"
                value={f.direccion}
              />
              {errores.direccion && <small className="field-error">{errores.direccion}</small>}
            </label>
          </>
        )}

        {paso === 'hogar' && (
          <>
            <label className="field">
              <span>Tipo de vivienda *</span>
              <select
                className={`control${errores.tipoVivienda ? ' control--error' : ''}`}
                onChange={(e) => cambiar('tipoVivienda', e.target.value)}
                value={f.tipoVivienda}
              >
                <option value="">Elige una opción</option>
                {VIVIENDAS.map((vivienda) => (
                  <option key={vivienda}>{vivienda}</option>
                ))}
              </select>
              {errores.tipoVivienda && (
                <small className="field-error">{errores.tipoVivienda}</small>
              )}
            </label>
            <SiNo
              error={errores.esPropia}
              nombre="esPropia"
              onCambio={(v) => cambiar('esPropia', v)}
              pregunta="¿La vivienda es propia?"
              valor={f.esPropia}
            />
            <SiNo
              error={errores.permiteMascotas}
              nombre="permiteMascotas"
              onCambio={(v) => cambiar('permiteMascotas', v)}
              pregunta="¿Allí se permiten mascotas?"
              valor={f.permiteMascotas}
            />
            <SiNo
              error={errores.tieneJardin}
              nombre="tieneJardin"
              onCambio={(v) => cambiar('tieneJardin', v)}
              pregunta="¿Tiene patio o jardín?"
              valor={f.tieneJardin}
            />
            <label className="field">
              <span>¿Cuántas personas viven en casa? *</span>
              <input
                className={`control${errores.personasEnCasa ? ' control--error' : ''}`}
                inputMode="numeric"
                max={100}
                min={1}
                onChange={(e) => cambiar('personasEnCasa', e.target.value.replace(/\D/g, ''))}
                type="number"
                value={f.personasEnCasa}
              />
              {errores.personasEnCasa && (
                <small className="field-error">{errores.personasEnCasa}</small>
              )}
            </label>
            <SiNo
              error={errores.alergicosEnCasa}
              nombre="alergicosEnCasa"
              onCambio={(v) => cambiar('alergicosEnCasa', v)}
              pregunta="¿Alguien en casa es alérgico a los animales?"
              valor={f.alergicosEnCasa}
            />
          </>
        )}

        {paso === 'experiencia' && (
          <>
            <SiNo
              error={errores.haTenidoMascotasAntes}
              nombre="haTenidoMascotasAntes"
              onCambio={(v) => cambiar('haTenidoMascotasAntes', v)}
              pregunta="¿Has tenido mascotas antes?"
              valor={f.haTenidoMascotasAntes}
            />
            <SiNo
              error={errores.tieneMascotasActualmente}
              nombre="tieneMascotasActualmente"
              onCambio={(v) => cambiar('tieneMascotasActualmente', v)}
              pregunta="¿Tienes mascotas actualmente?"
              valor={f.tieneMascotasActualmente}
            />
            {f.tieneMascotasActualmente && (
              <label className="field">
                <span>Cuéntanos de ellas *</span>
                <textarea
                  className={`control textarea${errores.descripcionMascotasActuales ? ' control--error' : ''}`}
                  maxLength={2000}
                  onChange={(e) => cambiar('descripcionMascotasActuales', e.target.value)}
                  placeholder="Especie, edad, cómo se llevan con otros animales…"
                  rows={3}
                  value={f.descripcionMascotasActuales}
                />
                {errores.descripcionMascotasActuales && (
                  <small className="field-error">{errores.descripcionMascotasActuales}</small>
                )}
              </label>
            )}
            <label className="field">
              <span>Experiencia con animales con cuidados especiales (opcional)</span>
              <textarea
                className="control textarea"
                maxLength={2000}
                onChange={(e) => cambiar('experienciaConAnimalesEspeciales', e.target.value)}
                placeholder="Animales mayores, con discapacidad, tratamientos…"
                rows={3}
                value={f.experienciaConAnimalesEspeciales}
              />
            </label>
          </>
        )}

        {paso === 'motivacion' && (
          <label className="field">
            <span>¿Por qué quieres adoptar a {mascota.nombre}? *</span>
            <textarea
              aria-describedby="motivacion-contador"
              className={`control textarea${errores.motivacion ? ' control--error' : ''}`}
              maxLength={MOTIVACION_MAX}
              onChange={(e) => cambiar('motivacion', e.target.value)}
              placeholder="Cuéntale a la fundación cómo sería su vida contigo."
              rows={6}
              value={f.motivacion}
            />
            <small
              aria-live="polite"
              className={`character-count${usadosMotivacion >= MOTIVACION_MAX ? ' character-count--limit' : ''}`}
              id="motivacion-contador"
            >
              {usadosMotivacion}/{MOTIVACION_MAX}
            </small>
            {errores.motivacion && <small className="field-error">{errores.motivacion}</small>}
          </label>
        )}

        {paso === 'enviar' && (
          <>
            <p className="field__hint">
              Revisa tus respuestas. Puedes volver a cualquier paso para corregirlas.
            </p>
            <section className="detail-panel" aria-labelledby="resumen-datos">
              <h3 id="resumen-datos">Tus datos</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Nombre</dt>
                  <dd>{f.nombreCompleto || 'Del perfil'}</dd>
                </div>
                <div>
                  <dt>Celular</dt>
                  <dd>{f.telefono ? `+57 ${formatearCelular(f.telefono)}` : 'Del perfil'}</dd>
                </div>
                <div>
                  <dt>Dirección</dt>
                  <dd>{f.direccion}</dd>
                </div>
              </dl>
            </section>
            <section className="detail-panel" aria-labelledby="resumen-hogar">
              <h3 id="resumen-hogar">Tu hogar</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Vivienda</dt>
                  <dd>
                    {f.tipoVivienda} · {f.esPropia ? 'propia' : 'no propia'}
                  </dd>
                </div>
                <div>
                  <dt>Permite mascotas</dt>
                  <dd>{siNo(Boolean(f.permiteMascotas))}</dd>
                </div>
                <div>
                  <dt>Patio o jardín</dt>
                  <dd>{siNo(Boolean(f.tieneJardin))}</dd>
                </div>
                <div>
                  <dt>Personas · alérgicos</dt>
                  <dd>
                    {f.personasEnCasa} · {siNo(Boolean(f.alergicosEnCasa))}
                  </dd>
                </div>
              </dl>
            </section>
            <section className="detail-panel" aria-labelledby="resumen-motivacion">
              <h3 id="resumen-motivacion">Tu motivación</h3>
              <p className="product-description">{f.motivacion}</p>
            </section>
          </>
        )}

        {errores.general && (
          <AlertBox tone="error" title="No pudimos continuar">
            {errores.general}
          </AlertBox>
        )}

        <div className="form-actions">
          {indice === 0 ? (
            <Link className="veto-button veto-button--secondary" href={`/adopcion/${mascotaId}`}>
              Cancelar
            </Link>
          ) : (
            <VetoButton onClick={() => irA(ORDEN[indice - 1])} variant="secondary">
              Atrás
            </VetoButton>
          )}
          <VetoButton loading={guardando} type="submit">
            {paso === 'enviar' ? 'Enviar solicitud' : 'Guardar y continuar'}
          </VetoButton>
        </div>
      </form>
    </div>
  );
}
