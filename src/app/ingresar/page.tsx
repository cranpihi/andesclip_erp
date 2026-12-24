'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/sb';
import { mensajeError } from '@/lib/errores';
import { PORTAL_URL } from '@/lib/env';

/** Solo rutas internas: evita que un enlace armado por otro lleve fuera del sitio. */
const destino = () => { const s = new URLSearchParams(location.search).get('siguiente') ?? '/'; return /^\/(?![/\\])/.test(s) && !s.startsWith('/ingresar') ? s : '/'; };

export default function Ingresar() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { sb.auth.getSession().then(({ data }) => { if (data.session) router.replace(destino()); }); }, [router]);
  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setOcupado(true); setErr('');
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: clave });
    if (error) { setErr(mensajeError(error)); setOcupado(false); } else router.replace(destino());
  }
  return (
    <div className="card login stack">
      <div><h1>Ingresa a tu ERP</h1><p className="muted">Usa el mismo correo y clave de tu cuenta AndesClip.</p></div>
      <form onSubmit={entrar} className="stack">
        <div><label htmlFor="e">Correo</label><input id="e" type="email" required autoComplete="email" value={email} onChange={(x) => setEmail(x.target.value)} /></div>
        <div><label htmlFor="c">Clave</label><input id="c" type="password" required autoComplete="current-password" value={clave} onChange={(x) => setClave(x.target.value)} /></div>
        {err && <div className="msg bad" role="alert">{err}</div>}
        <button className="btn acc ancho" disabled={ocupado}>{ocupado ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
      <p className="muted small">¿Sin cuenta o sin clave? <a href={`${PORTAL_URL}/ingresar`}>Créala o recupérala en AndesClip</a>. Si arriendas o eres propietario, regístrate con el correo que le diste a tu corredor.</p>
    </div>
  );
}
