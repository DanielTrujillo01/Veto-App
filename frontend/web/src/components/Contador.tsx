import { contarCaracteres } from '@veto/shared';

/** Contador "120/2000" de un texto libre; avisa al llegar al límite (cuenta como la base). */
export function Contador({ id, texto, maximo }: { id: string; texto: string; maximo: number }) {
  const usados = contarCaracteres(texto.trim());
  return (
    <small
      aria-live="polite"
      className={`character-count${usados >= maximo ? ' character-count--limit' : ''}`}
      id={id}
    >
      {usados}/{maximo}
      {usados >= maximo ? ' · Llegaste al límite de caracteres.' : ''}
    </small>
  );
}
