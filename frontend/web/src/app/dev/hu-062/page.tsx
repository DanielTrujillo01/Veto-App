import { redirect } from 'next/navigation';

/** El flujo definitivo de HU-062 está integrado en «Mis citas → Explorar reseñas». */
export default function Hu062DemoPage() {
  redirect('/resenas');
}
