'use client';
import { useEffect, useId, useRef, useState } from 'react';

export type Campo = {
  k: string; t: string; tipo?: 'text' | 'date' | 'monto' | 'area' | 'select'; ini?: string; ops?: Record<string, string>; opcional?: boolean; ayuda?: string; max?: string; min?: string; largo?: number;
};
export type Pedido = {
  titulo: string; texto?: React.ReactNode; campos?: Campo[]; boton: string; peligro?: boolean;
  resumen?: (v: Record<string, string>) => React.ReactNode; accion: (v: Record<string, string>) => Promise<unknown>;
};

/** Diálogo con un formulario corto. Se cierra solo si la acción termina bien. */
export default function Dialogo({ p, cerrar }: { p: Pedido; cerrar: (hecho: boolean) => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries((p.campos ?? []).map((c) => [c.k, c.ini ?? ''])));
  const [err, setErr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  async function enviar(e: React.FormEvent) {
    e.preventDefault(); if (ocupado) return;
    setOcupado(true); setErr('');
    try { await p.accion(v); cerrar(true); } catch (x) { setErr((x as Error).message); setOcupado(false); }
  }
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!ocupado) cerrar(false); }}>
      <form onSubmit={enviar} className="stack">
        <h2 id={id}>{p.titulo}</h2>
        {p.texto && <div className="muted">{p.texto}</div>}
        {p.campos?.map((c) => {
          const com = { id: id + c.k, value: v[c.k], required: !c.opcional, onChange: (e: { target: { value: string } }) => setV((x) => ({ ...x, [c.k]: e.target.value })) };
          return (
            <div key={c.k}>
              <label htmlFor={id + c.k}>{c.t}{c.opcional && <span className="muted"> (opcional)</span>}</label>
              {c.tipo === 'select' ? <select {...com}>{Object.entries(c.ops ?? {}).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                : c.tipo === 'area' ? <textarea {...com} maxLength={c.largo} />
                : <input {...com} type={c.tipo === 'date' ? 'date' : 'text'} inputMode={c.tipo === 'monto' ? 'decimal' : undefined} min={c.min} max={c.max} maxLength={c.largo} autoComplete="off" />}
              {c.ayuda && <p className="hint">{c.ayuda}</p>}
            </div>
          );
        })}
        {p.resumen?.(v)}
        {err && <div className="msg bad" role="alert">{err}</div>}
        <div className="pie"><button type="button" className="btn ghost" disabled={ocupado} onClick={() => cerrar(false)}>Cancelar</button><button className={`btn ${p.peligro ? 'bad' : 'acc'}`} disabled={ocupado}>{ocupado ? 'Guardando…' : p.boton}</button></div>
      </form>
    </dialog>
  );
}
