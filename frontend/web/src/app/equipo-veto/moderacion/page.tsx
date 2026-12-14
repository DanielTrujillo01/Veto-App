'use client';

/**
 * HU-066 · Moderación de contenido de aliados (servicios, productos, fotos de productos y fotos
 * o videos de adopción) y HU-063 · moderación de reseñas, en una sola bandeja con pestañas.
 *
 * API (rol EQUIPO_VETO), con `?estado=PUBLICADO|MARCADO|OCULTO` opcional:
 *   GET   /admin/moderacion/{servicios|productos|fotos|medios-adopcion|resenas}
 *   PATCH /admin/moderacion/{tipo}/:id   { estado, motivo? }
 *
 * Marcar u ocultar exige motivo (el backend responde 400 sin él). Cada decisión queda en
 * `accion_admin` con el administrador que la tomó, así que se pide confirmar antes de enviarla.
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import {
  FICHA_EQUIPO_VETO,
  fechaCorta,
  gruposEquipoVeto,
  mensajeAdmin,
} from '@/components/equipo-veto/menu';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';

type EstadoModeracion = 'PUBLICADO' | 'MARCADO' | 'OCULTO';
type Tipo = 'servicios' | 'productos' | 'fotos' | 'medios-adopcion' | 'resenas';

type Elemento = {
  id: string;
  moderacion: EstadoModeracion;
  titulo: string;
  dueno: string;
  detalle: string;
  fecha?: string;
  imagen?: string;
  esVideo?: boolean;
  calificacion?: number;
  comentario?: string | null;
};

type Crudo = Record<string, unknown> & { id: string; moderacion: EstadoModeracion };

const TIPOS: { id: Tipo; texto: string; clave: string; singular: string }[] = [
  { id: 'servicios', texto: 'Servicios', clave: 'servicios', singular: 'el servicio' },
  { id: 'productos', texto: 'Productos', clave: 'productos', singular: 'el producto' },
  { id: 'fotos', texto: 'Fotos de productos', clave: 'fotos', singular: 'la foto' },
  { id: 'medios-adopcion', texto: 'Fotos de adopción', clave: 'medios', singular: 'el archivo' },
  { id: 'resenas', texto: 'Reseñas', clave: 'resenas', singular: 'la reseña' },
];

const ESTADOS: { valor: EstadoModeracion; texto: string; tono: 'success' | 'warning' | 'error' }[] =
  [
    { valor: 'PUBLICADO', texto: 'Publicado', tono: 'success' },
    { valor: 'MARCADO', texto: 'Marcado', tono: 'warning' },
    { valor: 'OCULTO', texto: 'Oculto', tono: 'error' },
  ];

const ACCIONES: Record<EstadoModeracion, string> = {
  PUBLICADO: 'Publicar',
  MARCADO: 'Marcar',
  OCULTO: 'Ocultar',
};

const texto = (valor: unknown) => (typeof valor === 'string' ? valor : '');

/** Normaliza cada tipo de la API a una fila común de la bandeja. */
function normalizar(tipo: Tipo, fila: Crudo): Elemento {
  const base = { id: fila.id, moderacion: fila.moderacion };
  switch (tipo) {
    case 'servicios':
      return {
        ...base,
        titulo: texto(fila.nombre),
        dueno: texto(fila.aliado),
        detalle: `${texto(fila.tipoServicio)}${fila.activo === false ? ' · inactivo' : ''}`,
        fecha: texto(fila.creadoEn),
      };
    case 'productos':
      return {
        ...base,
        titulo: texto(fila.nombre),
        dueno: texto(fila.aliado),
        detalle: `${texto(fila.categoria)}${fila.activo === false ? ' · inactivo' : ''}`,
        fecha: texto(fila.creadoEn),
      };
    case 'fotos':
      return {
        ...base,
        titulo: texto(fila.producto),
        dueno: texto(fila.aliado),
        detalle: `Foto ${String(fila.posicion)}`,
        imagen: texto(fila.url),
      };
    case 'medios-adopcion':
      return {
        ...base,
        titulo: texto(fila.mascota),
        dueno: texto(fila.fundacion),
        detalle: `${fila.tipo === 'VIDEO' ? 'Video' : 'Foto'} ${String(fila.posicion)}`,
        imagen: texto(fila.url),
        esVideo: fila.tipo === 'VIDEO',
      };
    case 'resenas':
      return {
        ...base,
        titulo: texto(fila.aliadoNombre),
        dueno: 'Reseña de un tutor',
        detalle: '',
        fecha: texto(fila.creadaEn),
        calificacion: Number(fila.calificacion),
        comentario: (fila.comentario as string | null) ?? null,
      };
  }
}

function Miniatura({ elemento }: { elemento: Elemento }) {
  const [rota, setRota] = useState(false);
  if (!elemento.imagen) return null;
  if (rota || elemento.esVideo) {
    return (
      <a
        className="admin-thumb admin-thumb--empty"
        href={elemento.imagen}
        rel="noreferrer"
        target="_blank"
      >
        {elemento.esVideo ? '▶ Ver video' : 'Abrir archivo'}
      </a>
    );
  }
  return (
    <a className="admin-thumb" href={elemento.imagen} rel="noreferrer" target="_blank">
      <img
        alt={`Archivo de ${elemento.titulo}`}
        onError={() => setRota(true)}
        src={elemento.imagen}
      />
    </a>
  );
}

function Moderacion() {
  const router = useRouter();
  const parametros = useSearchParams();
  const tipoInicial = TIPOS.some((t) => t.id === parametros.get('tipo'))
    ? (parametros.get('tipo') as Tipo)
    : 'servicios';
  const [tipo, setTipo] = useState<Tipo>(tipoInicial);
  const [estado, setEstado] = useState<'' | EstadoModeracion>('');
  const [elementos, setElementos] = useState<Elemento[] | null>(null);
  const [error, setError] = useState('');
  const [accion, setAccion] = useState<{ elemento: Elemento; estado: EstadoModeracion } | null>(
    null,
  );
  const [motivo, setMotivo] = useState('');
  const [errorMotivo, setErrorMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<{ tono: 'success' | 'error'; texto: string } | null>(
    null,
  );

  const definicion = TIPOS.find((t) => t.id === tipo) ?? TIPOS[0];

  const cargar = useCallback(async () => {
    setElementos(null);
    setError('');
    try {
      const respuesta = await api<Record<string, Crudo[]>>(
        `/admin/moderacion/${tipo}${estado ? `?estado=${estado}` : ''}`,
      );
      const clave = TIPOS.find((t) => t.id === tipo)?.clave ?? tipo;
      setElementos((respuesta[clave] ?? []).map((fila) => normalizar(tipo, fila)));
    } catch (causa) {
      setElementos([]);
      setError(mensajeAdmin(causa, 'No pudimos cargar el contenido para revisar.'));
    }
  }, [tipo, estado]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function cambiarTipo(nuevo: Tipo) {
    setTipo(nuevo);
    setAccion(null);
    setResultado(null);
    router.replace(
      nuevo === 'servicios' ? '/equipo-veto/moderacion' : `/equipo-veto/moderacion?tipo=${nuevo}`,
      {
        scroll: false,
      },
    );
  }

  function abrir(elemento: Elemento, nuevoEstado: EstadoModeracion) {
    setAccion({ elemento, estado: nuevoEstado });
    setMotivo('');
    setErrorMotivo('');
    setResultado(null);
  }

  async function confirmar() {
    if (!accion) return;
    const requiereMotivo = accion.estado !== 'PUBLICADO';
    if (requiereMotivo && !motivo.trim()) {
      setErrorMotivo('Escribe el motivo: el aliado y el equipo lo verán en el registro.');
      return;
    }
    setGuardando(true);
    try {
      await api(`/admin/moderacion/${tipo}/${accion.elemento.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: accion.estado,
          ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
        }),
      });
      setElementos((actuales) =>
        (actuales ?? [])
          .map((item) =>
            item.id === accion.elemento.id ? { ...item, moderacion: accion.estado } : item,
          )
          .filter((item) => !estado || item.moderacion === estado),
      );
      const estadoTexto = ESTADOS.find((e) => e.valor === accion.estado)?.texto.toLowerCase();
      setResultado({
        tono: 'success',
        texto: `Ahora ${definicion.singular} «${accion.elemento.titulo}» está en estado ${estadoTexto}. La decisión quedó registrada con tu nombre y la fecha.`,
      });
      setAccion(null);
    } catch (causa) {
      if (causa instanceof ApiError && causa.fieldErrors.motivo) {
        setErrorMotivo(causa.fieldErrors.motivo);
      } else {
        setResultado({
          tono: 'error',
          texto: mensajeAdmin(causa, 'No pudimos guardar la decisión. Inténtalo de nuevo.'),
        });
        setAccion(null);
      }
    } finally {
      setGuardando(false);
    }
  }

  const panelConfirmacion = accion ? (
    <div
      className="admin-detail__confirm admin-moderation-confirm"
      role="dialog"
      aria-modal="false"
      aria-labelledby="confirmar-moderacion"
    >
      <strong id="confirmar-moderacion">
        {ACCIONES[accion.estado]} {definicion.singular} «{accion.elemento.titulo}»
      </strong>
      <p>
        {accion.estado === 'OCULTO'
          ? 'Dejará de mostrarse en la plataforma hasta que alguien del equipo lo vuelva a publicar.'
          : accion.estado === 'MARCADO'
            ? 'Seguirá visible, pero quedará señalado para seguimiento.'
            : 'Volverá a mostrarse en la plataforma.'}{' '}
        La acción queda registrada con tu nombre y la fecha.
      </p>
      <label className="field">
        <span className="field__label">
          Motivo {accion.estado !== 'PUBLICADO' ? <span>*</span> : '(opcional)'}
        </span>
        <textarea
          aria-invalid={Boolean(errorMotivo)}
          className="control admin-textarea"
          maxLength={500}
          onChange={(e) => {
            setMotivo(e.target.value);
            setErrorMotivo('');
          }}
          placeholder="Ej.: la foto no corresponde al producto publicado"
          rows={3}
          value={motivo}
        />
        {errorMotivo && (
          <span className="field-error" role="alert">
            {errorMotivo}
          </span>
        )}
      </label>
      <div className="form-actions form-actions--left">
        <VetoButton disabled={guardando} onClick={() => setAccion(null)} variant="secondary">
          Cancelar
        </VetoButton>
        <VetoButton loading={guardando} onClick={() => void confirmar()}>
          Sí, {ACCIONES[accion.estado].toLowerCase()}
        </VetoButton>
      </div>
    </div>
  ) : null;

  const conteo = elementos?.length ?? 0;
  const esGaleria = tipo === 'fotos' || tipo === 'medios-adopcion';

  return (
    <PanelShell
      acciones={
        <StatusBadge tone="neutral">
          {elementos === null
            ? 'Cargando…'
            : `${conteo} ${conteo === 1 ? 'elemento' : 'elementos'}`}
        </StatusBadge>
      }
      ficha={FICHA_EQUIPO_VETO}
      grupos={gruposEquipoVeto(tipo === 'resenas' ? 'resenas' : 'contenido', router.push)}
      leyenda="Equipo Veto"
      titulo={tipo === 'resenas' ? 'Moderación de reseñas' : 'Moderación de contenido'}
    >
      <p className="workspace-card__intro">
        Revisa lo que publican los aliados. El contenido oculto deja de verse en la plataforma; el
        marcado sigue visible y queda señalado para seguimiento.
      </p>

      <div className="workspace-tabs" role="tablist" aria-label="Tipo de contenido">
        {TIPOS.map((item) => (
          <button
            aria-selected={tipo === item.id}
            className={tipo === item.id ? 'is-active' : ''}
            key={item.id}
            onClick={() => cambiarTipo(item.id)}
            role="tab"
            type="button"
          >
            {item.texto}
          </button>
        ))}
      </div>

      <div className="admin-toolbar">
        <div aria-label="Filtrar por estado" className="admin-segmented" role="group">
          {[{ valor: '' as const, texto: 'Todos' }, ...ESTADOS].map((item) => (
            <button
              aria-pressed={estado === item.valor}
              className={estado === item.valor ? 'is-active' : ''}
              key={item.valor || 'todos'}
              onClick={() => setEstado(item.valor)}
              type="button"
            >
              {item.texto}
            </button>
          ))}
        </div>
      </div>

      {resultado && (
        <AlertBox
          tone={resultado.tono}
          title={resultado.tono === 'success' ? 'Decisión guardada' : 'No se guardó la decisión'}
        >
          {resultado.texto}
        </AlertBox>
      )}
      {error && (
        <AlertBox tone="error" title="No se pudo cargar el contenido">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      )}

      <section className="workspace-card admin-list" aria-live="polite">
        {elementos === null ? (
          <div className="workspace-loading">
            <span className="skeleton pet-skeleton-line" />
            <span className="skeleton pet-skeleton-line" />
            <span className="skeleton pet-skeleton-line pet-skeleton-line--short" />
          </div>
        ) : conteo === 0 ? (
          <div className="empty-state empty-state--compact">
            <span className="empty-state__illustration" aria-hidden="true">
              ✓
            </span>
            <h3>
              No hay {definicion.texto.toLowerCase()}{' '}
              {estado
                ? `en estado ${ESTADOS.find((e) => e.valor === estado)?.texto.toLowerCase()}`
                : 'para revisar'}
            </h3>
            <p>Cuando los aliados publiquen contenido aparecerá aquí.</p>
          </div>
        ) : (
          <ul className={esGaleria ? 'admin-gallery' : 'admin-rows'}>
            {elementos.map((elemento) => {
              const badge = ESTADOS.find((e) => e.valor === elemento.moderacion) ?? ESTADOS[0];
              return (
                <li
                  className={accion?.elemento.id === elemento.id ? 'is-active' : ''}
                  key={elemento.id}
                >
                  <Miniatura elemento={elemento} />
                  <div className="admin-rows__main">
                    <strong>{elemento.titulo}</strong>
                    {elemento.calificacion !== undefined && (
                      <span
                        aria-label={`${elemento.calificacion} de 5 estrellas`}
                        className="admin-stars"
                      >
                        {'★'.repeat(elemento.calificacion)}
                        <span aria-hidden="true">{'★'.repeat(5 - elemento.calificacion)}</span>
                      </span>
                    )}
                    {elemento.comentario !== undefined && (
                      <p className="admin-rows__quote">
                        {elemento.comentario
                          ? `“${elemento.comentario}”`
                          : 'Sin comentario, solo calificación.'}
                      </p>
                    )}
                    <span>
                      {elemento.dueno}
                      {elemento.detalle && ` · ${elemento.detalle}`}
                      {elemento.fecha && ` · ${fechaCorta(elemento.fecha)}`}
                    </span>
                  </div>
                  <StatusBadge tone={badge.tono}>{badge.texto}</StatusBadge>
                  <div className="admin-rows__actions">
                    {ESTADOS.filter((e) => e.valor !== elemento.moderacion).map((e) => (
                      <button
                        className={`admin-action admin-action--${e.tono}`}
                        key={e.valor}
                        onClick={() => abrir(elemento, e.valor)}
                        type="button"
                      >
                        {ACCIONES[e.valor]}
                      </button>
                    ))}
                  </div>
                  {accion?.elemento.id === elemento.id && panelConfirmacion}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PanelShell>
  );
}

export default function PaginaModeracion() {
  return (
    <Suspense fallback={null}>
      <Moderacion />
    </Suspense>
  );
}
