'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSesion } from '@/components/Marco';
import { rpc, sb } from '@/lib/sb';
import { PORTAL_URL } from '@/lib/env';
import { cuando, fecha, mes, nombreCobro, pesos, sumarDias } from '@/lib/formato';
import type { PanelDatos } from '@/lib/tipos';

type Item = { k: string; f: string; t: string; s: string; m?: string; h: string; ext?: boolean; tag: string; tono: string; g: 'ya' | 'semana' | 'luego' };
type Tarea = { id: string; titulo: string; vence_el: string };
const GRUPOS = { ya: 'Requieren tu acción', semana: 'Próximos 7 días', luego: 'Más adelante' } as const;

export default function Resumen() {
  const { menu, uid } = useSesion();
  const router = useRouter();
  const [d, setD] = useState<PanelDatos | null>(null);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!menu.usa) { router.replace('/compromisos'); return; }
    rpc<PanelDatos>('erp_panel').then(setD, (e: Error) => setErr(e.message));
    // Las tareas del CRM de AndesClip conviven con los compromisos del arriendo.
    sb.from('crm_tareas').select('id,titulo,vence_el').eq('user_id', uid).is('hecha_en', null).not('vence_el', 'is', null).order('vence_el').limit(50)
      .then(({ data }) => setTareas((data ?? []) as Tarea[]));
  }, [menu.usa, uid, router]);

  const items = useMemo<Item[]>(() => {
    if (!d) return [];
    const { hoy } = d; const fin7 = sumarDias(hoy, 7);
    const grupo = (f: string): Item['g'] => (f <= hoy ? 'ya' : f <= fin7 ? 'semana' : 'luego');
    const con = new Map(d.contratos.map((c) => [c.id, c]));
    const x: Item[] = [];
    for (const q of d.cobros) {
      const c = con.get(q.contrato_id); if (!c || q.estado === 'pagado') continue;
      const rev = q.estado === 'por_confirmar';
      x.push({ k: q.id, f: q.vence_el, h: `/contratos/${c.id}`, t: `${c.arr_nombre} · ${nombreCobro(q)}`, s: `${c.propiedad} · ${rev ? 'informó un pago' : `vence ${cuando(q.vence_el, hoy)}`}`,
        m: pesos(rev ? q.informado : q.saldo), tag: rev ? 'Por confirmar' : q.estado === 'atrasado' ? 'Atrasado' : 'Por cobrar', tono: rev ? 'warn' : q.estado === 'atrasado' ? 'bad' : '', g: rev ? 'ya' : grupo(q.vence_el) });
    }
    for (const c of d.contratos) {
      const h = `/contratos/${c.id}`;
      if (c.por_liquidar > 0) x.push({ k: 'l' + c.id, f: hoy, h, t: `Liquidar a ${c.prop_nombre}`, s: c.propiedad, m: pesos(c.por_liquidar), tag: 'Por liquidar', tono: 'info', g: 'ya' });
      if (c.estado !== 'vigente') continue;
      if (c.termino && c.termino >= hoy && c.termino <= sumarDias(hoy, 60)) x.push({ k: 't' + c.id, f: c.termino, h, t: c.renovacion_auto ? 'Se renueva el contrato' : 'Termina el contrato', s: `${c.propiedad} · ${fecha(c.termino)}`, tag: 'Contrato', tono: 'info', g: grupo(c.termino) });
      if (c.proximo_reajuste && c.proximo_reajuste <= sumarDias(hoy, 30)) x.push({ k: 'r' + c.id, f: c.proximo_reajuste, h, t: 'Reajustar la renta', s: `${c.propiedad} · ${fecha(c.proximo_reajuste)}`, tag: 'Reajuste', tono: 'info', g: grupo(c.proximo_reajuste) });
    }
    for (const t of tareas) if (t.vence_el <= sumarDias(hoy, 30)) x.push({ k: t.id, f: t.vence_el, h: `${PORTAL_URL}/cuenta/tareas`, ext: true, t: t.titulo, s: `Tarea de AndesClip · ${cuando(t.vence_el, hoy)}`, tag: 'Tarea', tono: '', g: grupo(t.vence_el) });
    return x.sort((a, b) => a.f.localeCompare(b.f));
  }, [d, tareas]);

  if (err) return <div className="msg bad" role="alert">{err}</div>;
  if (!d) return <p className="muted" role="status">Cargando…</p>;
  const este = d.hoy.slice(0, 7);
  const suma = (f: (q: PanelDatos['cobros'][number]) => boolean) => d.cobros.filter(f).reduce((s, q) => s + Number(q.saldo ?? 0), 0);
  const atrasado = suma((q) => q.estado === 'atrasado');
  const cobradoMes = d.cobros.filter((q) => q.vence_el.startsWith(este)).reduce((s, q) => s + Math.min(Number(q.pagado), Number(q.clp ?? 0)), 0);
  const totalMes = d.cobros.filter((q) => q.vence_el.startsWith(este)).reduce((s, q) => s + Number(q.clp ?? 0), 0);
  const liquidar = d.contratos.reduce((s, c) => s + Number(c.por_liquidar), 0);
  const vigentes = d.contratos.filter((c) => c.estado === 'vigente').length;
  return (
    <div className="stack">
      <div className="cab"><div><h1>Resumen</h1><p className="muted">{vigentes} {vigentes === 1 ? 'contrato vigente' : 'contratos vigentes'}{d.uf ? ` · UF de hoy ${pesos(d.uf)}` : ''}</p></div><Link className="btn acc" href="/contratos/nuevo">Nuevo contrato</Link></div>
      {d.contratos.length === 0 ? (
        <div className="card vacio"><h2>Agrega tu primer contrato</h2><p>El ERP crea el cobro de cada mes, avisa a tu arrendatario y calcula la liquidación del propietario.</p><Link className="btn" href="/contratos/nuevo">Agregar contrato</Link></div>
      ) : (
        <div className="kpis">
          <div className="kpi"><span>Cobrado de {mes(d.hoy).split(' ')[0]}</span><b>{pesos(cobradoMes)}</b><small>de {pesos(totalMes)}</small></div>
          <div className="kpi"><span>Atrasado</span><b className={atrasado > 0 ? 'bad' : ''}>{pesos(atrasado)}</b><small>{d.cobros.filter((q) => q.estado === 'atrasado').length} cobros</small></div>
          <div className="kpi"><span>Cobrado sin liquidar</span><b>{pesos(liquidar)}</b><small>antes de tu comisión</small></div>
        </div>
      )}
      {(Object.keys(GRUPOS) as Item['g'][]).map((g) => {
        const l = items.filter((i) => i.g === g);
        return l.length > 0 && (
          <section key={g}><h2 className="gt">{GRUPOS[g]} <span>{l.length}</span></h2>
            <ul className="lista">{l.map((i) => {
              const dentro = <><span className="li-t"><strong>{i.t}</strong><small>{i.s}</small></span><span className="li-r">{i.m && <b>{i.m}</b>}<span className={`tag ${i.tono}`}>{i.tag}</span></span></>;
              return <li key={i.k}>{i.ext ? <a href={i.h}>{dentro}</a> : <Link href={i.h}>{dentro}</Link>}</li>;
            })}</ul>
          </section>
        );
      })}
      {d.contratos.length > 0 && items.length === 0 && <div className="card vacio"><h2>Todo al día</h2><p>No tienes compromisos en los próximos 30 días.</p></div>}
    </div>
  );
}
