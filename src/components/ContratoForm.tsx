'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { rpc, sb } from '@/lib/sb';
import { useSesion } from '@/components/Marco';
import { celularValido, rutValido } from '@/lib/rut';
import { hoyCL, numero } from '@/lib/formato';
import type { Contrato, Moneda } from '@/lib/tipos';

type Aviso = { id: string; titulo: string | null; comuna: string | null; precio: number | null; moneda: Moneda | null };
const coma = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

export default function ContratoForm({ c }: { c?: Contrato }) {
  const router = useRouter();
  const { uid } = useSesion();
  const hoy = hoyCL();
  const [v, setV] = useState<Record<string, string>>({
    aviso_id: c?.aviso_id ?? '', propiedad: c?.propiedad ?? '', comuna: c?.comuna ?? '', arr_nombre: c?.arr_nombre ?? '', arr_email: c?.arr_email ?? '', arr_telefono: c?.arr_telefono ?? '', arr_rut: c?.arr_rut ?? '',
    prop_nombre: c?.prop_nombre ?? '', prop_email: c?.prop_email ?? '', prop_telefono: c?.prop_telefono ?? '', prop_rut: c?.prop_rut ?? '', moneda: c?.moneda ?? 'CLP', renta: coma(c?.renta), dia_pago: String(c?.dia_pago ?? 5),
    inicio: c?.inicio ?? hoy, termino: c?.termino ?? '', primer_cobro: hoy.slice(0, 7), garantia: coma(c?.garantia), comision_pct: coma(c?.comision_pct ?? 0), proximo_reajuste: c?.proximo_reajuste ?? '',
    instrucciones_pago: c?.instrucciones_pago ?? '', notas: c?.notas ?? '',
  });
  const [auto, setAuto] = useState(c?.renovacion_auto ?? true);
  const [iva, setIva] = useState(c?.comision_iva ?? false);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [err, setErr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    sb.from('avisos').select('id,titulo,comuna,precio,moneda').eq('user_id', uid).eq('operacion', 'Arriendo').order('creado_en', { ascending: false }).limit(200).then(({ data }) => setAvisos((data ?? []) as Aviso[]));
  }, [uid]);
  const poner = (k: string, x: string) => setV((a) => ({ ...a, [k]: x }));
  function elegirAviso(id: string) {
    const a = avisos.find((x) => x.id === id);
    setV((o) => ({ ...o, aviso_id: id, ...(a && !c ? { propiedad: o.propiedad || a.titulo || '', comuna: o.comuna || a.comuna || '', ...(a.precio && !o.renta ? { renta: coma(a.precio), moneda: a.moneda ?? 'UF' } : {}) } : {}) }));
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); if (ocupado) return;
    const malo = (['arr', 'prop'] as const).flatMap((q) => [
      v[`${q}_rut`] && !rutValido(v[`${q}_rut`]) ? `El RUT del ${q === 'arr' ? 'arrendatario' : 'propietario'} no es válido.` : '',
      v[`${q}_telefono`] && !celularValido(v[`${q}_telefono`]) ? `El celular del ${q === 'arr' ? 'arrendatario' : 'propietario'} no es válido.` : '',
    ]).find(Boolean) || (!numero(v.renta, v.moneda as Moneda) ? 'Escribe el valor de la renta.' : '');
    if (malo) { setErr(malo); return; }
    setOcupado(true); setErr('');
    try {
      const m = v.moneda as Moneda;
      const id = await rpc<string>('erp_guardar_contrato', { p: {
        ...v, ...(c ? { id: c.id } : {}), renta: String(numero(v.renta, m)), garantia: v.garantia ? String(numero(v.garantia, m)) : '', comision_pct: String(numero(v.comision_pct, 'UF') ?? 0),
        primer_cobro: v.primer_cobro ? `${v.primer_cobro}-01` : '', renovacion_auto: auto, comision_iva: iva,
      } });
      router.replace(`/contratos/${id}`);
    } catch (x) { setErr((x as Error).message); setOcupado(false); }
  }
  // Función que devuelve el campo (no un componente) para no perder el foco al escribir.
  const campo = (k: string, t: string, o: { tipo?: string; req?: boolean; ayuda?: string; modo?: 'decimal' | 'numeric' | 'tel' | 'email'; max?: number; dis?: boolean } = {}) => (
    <div><label htmlFor={k}>{t}{!o.req && <span className="muted"> (opcional)</span>}</label>
      <input id={k} type={o.tipo ?? 'text'} inputMode={o.modo} required={o.req} maxLength={o.max} disabled={o.dis} autoComplete="off" value={v[k]} onChange={(e) => poner(k, e.target.value)} />
      {o.ayuda && <p className="hint">{o.ayuda}</p>}</div>
  );
  return (
    <form className="stack form" onSubmit={guardar}>
      <h1>{c ? 'Editar contrato' : 'Nuevo contrato'}</h1>
      <fieldset className="card"><legend>Propiedad</legend>
        {avisos.length > 0 && <div><label htmlFor="aviso_id">Aviso de AndesClip<span className="muted"> (opcional)</span></label><select id="aviso_id" value={v.aviso_id} onChange={(e) => elegirAviso(e.target.value)}><option value="">Sin aviso</option>{avisos.map((a) => <option key={a.id} value={a.id}>{a.titulo ?? 'Aviso sin título'}{a.comuna ? `, ${a.comuna}` : ''}</option>)}</select></div>}
        <div className="cols">{campo('propiedad', 'Dirección o nombre', { req: true, max: 160 })}{campo('comuna', 'Comuna', { max: 80 })}</div>
      </fieldset>
      <fieldset className="card"><legend>Arrendatario</legend>
        <div className="cols">{campo('arr_nombre', 'Nombre', { req: true, max: 120 })}{campo('arr_email', 'Correo', { tipo: 'email', max: 254 })}{campo('arr_telefono', 'Celular', { modo: 'tel' })}{campo('arr_rut', 'RUT', { max: 14 })}</div>
        <p className="hint">Quien tenga una cuenta AndesClip con este correo verá el contrato y podrá informar pagos. Revísalo bien.</p>
      </fieldset>
      <fieldset className="card"><legend>Propietario</legend>
        <div className="cols">{campo('prop_nombre', 'Nombre', { req: true, max: 120 })}{campo('prop_email', 'Correo', { tipo: 'email', max: 254 })}{campo('prop_telefono', 'Celular', { modo: 'tel' })}{campo('prop_rut', 'RUT', { max: 14 })}</div>
        <p className="hint">Con este correo verá los cobros del arriendo y sus liquidaciones.</p>
      </fieldset>
      <fieldset className="card"><legend>Renta y plazos</legend>
        <div className="cols">
          <div><label htmlFor="moneda">Moneda</label><select id="moneda" disabled={!!c} value={v.moneda} onChange={(e) => poner('moneda', e.target.value)}><option value="CLP">Pesos</option><option value="UF">UF</option></select></div>
          {campo('renta', 'Renta mensual', { req: true, modo: 'decimal', dis: !!c, ayuda: c ? 'Para cambiarla usa «Reajustar renta» en el contrato.' : undefined })}
          {campo('dia_pago', 'Día de pago (1 a 28)', { req: true, modo: 'numeric', max: 2, ayuda: c ? 'Vale para los cobros que se creen desde ahora.' : undefined })}
          {campo('inicio', 'Inicio', { tipo: 'date', req: true })}{campo('termino', 'Término', { tipo: 'date' })}
          {!c && campo('primer_cobro', 'Primer mes a cobrar aquí', { tipo: 'month', req: true, ayuda: 'Los meses anteriores no se crean.' })}
          {campo('garantia', `Garantía en ${v.moneda === 'UF' ? 'UF' : 'pesos'}`, { modo: 'decimal' })}{campo('proximo_reajuste', 'Próximo reajuste', { tipo: 'date', ayuda: 'Te avisamos 15 días antes.' })}
        </div>
        <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /><span>Se renueva solo: seguir cobrando después del término</span></label>
      </fieldset>
      <fieldset className="card"><legend>Administración</legend>
        <div className="cols">{campo('comision_pct', 'Tu comisión (% de lo cobrado)', { req: true, modo: 'decimal', max: 5 })}</div>
        <label className="check"><input type="checkbox" checked={iva} onChange={(e) => setIva(e.target.checked)} /><span>Sumar IVA (19 %) a la comisión</span></label>
        <div><label htmlFor="instrucciones_pago">Dónde debe pagar el arrendatario<span className="muted"> (opcional)</span></label><textarea id="instrucciones_pago" maxLength={500} value={v.instrucciones_pago} onChange={(e) => poner('instrucciones_pago', e.target.value)} /><p className="hint">El arrendatario lo verá en sus compromisos.</p></div>
        <div><label htmlFor="notas">Notas internas<span className="muted"> (opcional)</span></label><textarea id="notas" maxLength={1000} value={v.notas} onChange={(e) => poner('notas', e.target.value)} /><p className="hint">Solo las ves tú y los administradores de tu corredora.</p></div>
      </fieldset>
      {err && <div className="msg bad" role="alert">{err}</div>}
      <div className="pie"><button type="button" className="btn ghost" onClick={() => router.back()}>Cancelar</button><button className="btn acc" disabled={ocupado}>{ocupado ? 'Guardando…' : c ? 'Guardar cambios' : 'Crear contrato'}</button></div>
    </form>
  );
}
