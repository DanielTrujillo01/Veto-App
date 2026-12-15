import { NOMBRE_COOKIE_SESION } from './identidad.service';

/**
 * La web en Vercel y la API en Render son orígenes distintos. `Lax` impide que
 * el navegador adjunte la cookie en los `fetch` desde la web hacia la API.
 * En producción se requiere `None` junto con `Secure`; en desarrollo se
 * conserva `Lax` para poder usar HTTP en localhost.
 */
const atributosSameSite = () =>
  process.env.NODE_ENV === 'production' ? '; SameSite=None; Secure' : '; SameSite=Lax';

/** Cookie de sesión: HttpOnly, para que ningún script de la web pueda leer el token. */
export function cookieSesion(valor: string, maxAge: number): string {
  return `${NOMBRE_COOKIE_SESION}=${valor}; HttpOnly; Path=/${atributosSameSite()}; Max-Age=${maxAge}`;
}

/**
 * Cookie de corta vida del flujo de Google (HU-003). Solo viaja a las rutas de ese flujo.
 * La política de producción también permite el retorno desde Google y las llamadas de la web a la API.
 */
export function cookieGoogle(nombre: string, valor: string, maxAge: number): string {
  return `${nombre}=${valor}; HttpOnly; Path=/api/identidad/google${atributosSameSite()}; Max-Age=${maxAge}`;
}

/** Valor de la cookie `nombre` en el encabezado `Cookie`, o undefined si no está. */
export function leerCookie(encabezado: string | undefined, nombre: string): string | undefined {
  const valor = encabezado
    ?.split(';')
    .map((parte) => parte.trim())
    .find((parte) => parte.startsWith(`${nombre}=`))
    ?.slice(nombre.length + 1);
  return valor ? valor : undefined;
}

export const COOKIE_REAUTENTICACION = 'veto_reauth';
export const COOKIE_RECUPERACION = 'veto_password_recovery';

/**
 * Constancia de que la persona volvió a pasar por Google (HU-003). Vale para las rutas de
 * identidad (eliminar cuenta) y no la lee ningún script.
 */
export function cookieReautenticacion(valor: string, maxAge: number): string {
  return `${COOKIE_REAUTENTICACION}=${valor}; HttpOnly; Path=/api/identidad${atributosSameSite()}; Max-Age=${maxAge}`;
}

/** Token temporal de restablecimiento: HttpOnly y limitado a las rutas de recuperación. */
export function cookieRecuperacion(valor: string, maxAge: number): string {
  return `${COOKIE_RECUPERACION}=${valor}; HttpOnly; Path=/api/identidad/recuperacion${atributosSameSite()}; Max-Age=${maxAge}`;
}
