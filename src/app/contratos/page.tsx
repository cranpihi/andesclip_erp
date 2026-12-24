'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { rpc } from '@/lib/sb';
import { monto } from '@/lib/formato';
import type { PanelDatos } from '@/lib/tipos';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Contratos() {
  const [d, setD] = useState<PanelDatos | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [est, setEst] = useState('vigente');
  useEffect(() => { rpc<PanelDatos>('erp_panel').then(setD, (e: Error) => setErr(e.message)); }, []);
  if (err) return <div className="msg bad" role="alert">{err}</div>;
  if (!d) return <p className="muted" role="status">Cargando…</p>;
  const l = d.contratos.filter((c) => (est === 'todos' || c.estado === est) && norm(`${c.propiedad} ${c.comuna ?? ''} ${c.arr_nombre} ${c.prop_nombre} ${c.corredor ?? ''}`).includes(norm(q.trim())));
  const marca = (id: string) => { const e = d.cobros.filter((x) => x.contrato_id === id).map((x) => x.estado); return e.includes('por_confirmar') ? ['warn', 'Por confirmar'] : e.includes('atrasado') ? ['bad', 'Atrasado'] : ['ok', 'Al día']; };
  return (
    <div className="stack">
      <div className="cab"><h1>Contratos</h1><Link className="btn acc" href="/contratos/nuevo">Nuevo contrato</Link></div>
      <div className="filtros">
        <input type="search" aria-label="Buscar" placeholder="Propiedad, arrendatario o propietario" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Estado" value={est} onChange={(e) => setEst(e.target.value)}><option value="vigente">Vigentes</option><option value="terminado">Terminados</option><option value="todos">Todos</option></select>
      </div>
      {l.length === 0 ? <div className="card vacio"><h2>{d.contratos.length ? 'Ningún contrato coincide' : 'Aún no tienes contratos'}</h2><p>{d.contratos.length ? 'Prueba con otro nombre o estado.' : 'Agrega el primero para empezar a cobrar.'}</p></div> : (
        <ul className="lista">{l.map((c) => { const [t, m] = marca(c.id); return (
          <li key={c.id}><Link href={`/contratos/${c.id}`}>
            <span className="li-t"><strong>{c.propiedad}{c.comuna ? `, ${c.comuna}` : ''}</strong><small>{c.arr_nombre} · paga el día {c.dia_pago}{c.mio ? '' : ` · corredor: ${c.corredor ?? 'equipo'}`}</small></span>
            <span className="li-r"><b>{monto(c.renta, c.moneda)}</b><span className={`tag ${c.estado === 'vigente' ? t : ''}`}>{c.estado === 'vigente' ? m : 'Terminado'}</span></span>
          </Link></li>); })}</ul>
      )}
    </div>
  );
}
