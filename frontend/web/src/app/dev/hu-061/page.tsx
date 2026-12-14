import { redirect } from 'next/navigation';

/** La prueba de HU-061 ahora vive en el flujo real de citas del tutor. */
export default function Hu061DemoPage() {
  redirect('/citas');
}
