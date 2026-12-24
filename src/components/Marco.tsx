'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { sb } from '@/lib/sb';
import { mensajeError } from '@/lib/errores';
import { PORTAL_URL } from '@/lib/env';
import LogoMarca from '@/components/LogoMarca';

type Menu = { usa: boolean; por_confirmar: number; parte: boolean; por_pagar: number };
type Ses = { uid: string; email: string; menu: Menu; refrescar: () => void };
const Ctx = createContext<Ses | null>(null);
export const useSesion = () => useContext(Ctx) as Ses;

/** Encabezado, menú y sesión. Fuera de /ingresar nada se muestra sin sesión; los permisos reales los aplica la base. */
export default function Marco({ children }: { children: React.ReactNode }) {
  const ruta = usePathname() ?? '/';
  const router = useRouter();
  const [u, setU] = useState<{ uid: string; email: string } | null | undefined>(undefined);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [falla, setFalla] = useState('');
  const publica = ruta === '/ingresar';

  useEffect(() => {
    // Se actualiza solo si cambia la persona: Supabase avisa también cada vez que renueva la sesión.
    const { data } = sb.auth.onAuthStateChange((_e, s) => setU((a) => (s ? (a?.uid === s.user.id ? a : { uid: s.user.id, email: s.user.email ?? '' }) : null)));
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = u?.uid;
  const refrescar = useCallback(() => {
    if (!uid) return;
    sb.rpc('erp_menu').then(({ data, error }) => { if (error) setFalla(mensajeError(error)); else { setFalla(''); setMenu(data as Menu); } });
  }, [uid]);
  useEffect(() => { setMenu(null); refrescar(); }, [refrescar]);
  useEffect(() => {
    if (u === null && !publica) router.replace(`/ingresar?siguiente=${encodeURIComponent(ruta)}`);
  }, [u, publica, ruta, router]);

  const nav = !u || !menu ? [] : [
    ...(menu.usa ? [{ h: '/', t: 'Resumen', n: menu.por_confirmar }, { h: '/contratos', t: 'Contratos', n: 0 }] : []),
    ...(menu.parte || !menu.usa ? [{ h: '/compromisos', t: 'Mis compromisos', n: menu.por_pagar }] : []),
  ];
  const actual = (h: string) => (h === '/' ? ruta === '/' : ruta.startsWith(h));
  return (
    <>
      <header className="hd"><div className="wrap">
        <Link href="/" className="logo"><LogoMarca /><span>AndesClip <em>ERP</em></span></Link>
        {u && <div className="hd-r"><a href={`${PORTAL_URL}/cuenta`}>Ir al portal</a><button type="button" className="link" onClick={() => sb.auth.signOut({ scope: 'local' })}>Salir</button></div>}
      </div>
      {nav.length > 0 && <nav className="wrap nav" aria-label="Principal">{nav.map((i) => (
        <Link key={i.h} href={i.h} aria-current={actual(i.h) ? 'page' : undefined}>{i.t}{i.n > 0 && <span className="nb" aria-label={`${i.n} pendientes`}>{i.n}</span>}</Link>
      ))}</nav>}
      </header>
      <main className="wrap">
        {publica ? children
          : falla ? <div className="card vacio"><h2>No pudimos cargar tus datos</h2><p>{falla}</p><button className="btn" type="button" onClick={refrescar}>Reintentar</button></div>
          : u && menu ? <Ctx.Provider value={{ ...u, menu, refrescar }}>{children}</Ctx.Provider>
          : <p className="muted" role="status">Cargando…</p>}
      </main>
    </>
  );
}
