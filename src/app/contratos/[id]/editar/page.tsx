'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { rpc } from '@/lib/sb';
import ContratoForm from '@/components/ContratoForm';
import type { Detalle } from '@/lib/tipos';

export default function Editar() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Detalle | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { rpc<Detalle>('erp_contrato', { p_id: id }).then(setD, (e: Error) => setErr(e.message)); }, [id]);
  if (err || (d && !d.mio)) return <div className="msg bad" role="alert">{err || 'Solo el corredor del contrato puede editarlo.'}</div>;
  return d ? <ContratoForm c={d.contrato} /> : <p className="muted" role="status">Cargando…</p>;
}
