'use client';
import { useCallback, useEffect, useState } from 'react';
import { rpc } from '@/lib/sb';
import { useSesion } from '@/components/Marco';
import Dialogo, { type Pedido } from '@/components/Dialogo';
import { cuando, fecha, hoyCL, monto, nombreCobro, numero, pesos, wa } from '@/lib/formato';
import { ESTADO, MEDIO, type Cobro, type Compromiso } from '@/lib/tipos';

/** Lo que ven el arrendatario (qué debe pagar) y el propietario (qué se cobró y qué le transfirieron). */
export default function Compromisos() {
  const { email, refrescar } = useSesion();
  const [l, setL] = useState<Compromiso[] | null>(null);
  const [err, setErr] = useState('');
  const [ped, setPed] = useState<Pedido | null>(null);
  const cargar = useCallback(() => rpc<Compromiso[]>('mis_compromisos').then(setL, (e: Error) => setErr(e.message)), []);
  useEffect(() => { cargar(); }, [cargar]);
  if (err) return <div className="msg bad" role="alert">{err}</div>;
  if (!l) return <p className="muted" role="status">Cargando…</p>;
  const hoy = hoyCL();
  const informar = (c: Compromiso, q: Cobro) => setPed({
    titulo: 'Informar un pago', texto: 'Primero paga con las instrucciones de tu corredor. Aquí solo le avisas para que lo confirme.', boton: 'Informar pago',
    campos: [{ k: 'monto', t: 'Monto pagado', tipo: 'monto', ini: String(q.saldo ?? '') }, { k: 'fecha', t: 'Fecha del pago', tipo: 'date', ini: hoy, max: hoy }, { k: 'medio', t: 'Medio', tipo: 'select', ini: 'transferencia', ops: MEDIO }, { k: 'ref', t: 'N.º de operación', opcional: true, largo: 80, ayuda: `Ayuda a ${c.corredor.nombre} a encontrar tu pago.` }],
    accion: (v) => rpc('erp_informar_pago', { p_cobro: q.id, p_monto: numero(v.monto), p_fecha: v.fecha, p_medio: v.medio, p_ref: v.ref }),
  });
  return (
    <div className="stack">
      <h1>Mis compromisos</h1>
      {l.length === 0 && <div className="card vacio"><h2>No tienes contratos asociados</h2><p>Pide a tu corredor que registre tu contrato con el correo <strong>{email}</strong>.</p></div>}
      {l.map((c) => {
        const arr = c.papel === 'arrendatario';
        const abiertos = c.cobros.filter((q) => q.estado !== 'pagado').sort((a, b) => a.vence_el.localeCompare(b.vence_el));
        const pagados = c.cobros.filter((q) => q.estado === 'pagado').slice(0, 12);
        return (
          <section key={c.id + c.papel} className="card stack">
            <div className="cab"><div><h2>{c.propiedad}</h2><p className="muted">{arr ? 'Arriendas esta propiedad' : `Tu propiedad, arrendada a ${c.arrendatario}`} · {monto(c.renta, c.moneda)} al mes</p></div>{c.estado === 'terminado' && <span className="tag">Terminado</span>}</div>
            {abiertos.length === 0 ? <div className="msg ok">{arr ? 'Estás al día.' : 'El arriendo está al día.'}</div> : (
              <ul className="cobros">{abiertos.map((q) => (
                <li key={q.id} className="cobro"><div className="co-h"><div><strong>{nombreCobro(q)}</strong><small>Vence el {fecha(q.vence_el)}, {cuando(q.vence_el, hoy)}</small></div><div className="li-r"><b>{pesos(q.saldo)}</b><span className={`tag ${ESTADO[q.estado].c}`}>{ESTADO[q.estado].t}</span></div></div>
                  {q.moneda === 'UF' && <small>{monto(q.monto, 'UF')}{q.estimado ? ', estimado con la UF de hoy: puede cambiar al vencer' : ''}</small>}
                  {q.informado > 0 && <small>{arr ? 'Informaste' : 'Se informaron'} {pesos(q.informado)}. El corredor debe confirmarlo.</small>}
                  {q.rechazo && <div className="msg bad">Tu último pago no se confirmó: {q.rechazo}</div>}
                  {arr && q.estado !== 'por_confirmar' && <div className="acc"><button className="btn sm acc" onClick={() => informar(c, q)}>Informar pago</button></div>}</li>))}</ul>
            )}
            {arr && c.instrucciones_pago && <div className="msg info"><strong>Dónde pagar</strong><p className="notas">{c.instrucciones_pago}</p></div>}
            {!arr && (c.liquidaciones?.length ? <details open><summary>Liquidaciones recibidas</summary><ul className="cobros">{c.liquidaciones.map((x) => <li key={x.id} className="cobro"><div className="co-h"><strong>{pesos(x.neto)}</strong><small>{fecha(x.transferida_el)}</small></div><small>Cobrado {pesos(x.cobrado)} · comisión {pesos(Number(x.comision) + Number(x.iva))}{x.iva > 0 ? ' con IVA' : ''}{x.descuentos > 0 ? ` · descuentos ${pesos(x.descuentos)} (${x.detalle})` : ''}</small></li>)}</ul></details> : <p className="muted">Aún no hay liquidaciones.</p>)}
            {pagados.length > 0 && <details><summary>{arr ? 'Pagos anteriores' : 'Meses pagados'} ({pagados.length})</summary><ul className="simple">{pagados.map((q) => <li key={q.id}><span>{nombreCobro(q)}</span><b>{pesos(q.clp)}</b></li>)}</ul></details>}
            <p className="muted small">Contrato desde el {fecha(c.inicio)}{c.termino ? ` hasta el ${fecha(c.termino)}${c.renovacion_auto ? ', se renueva' : ''}` : ''}{c.garantia != null ? ` · garantía ${monto(c.garantia, c.moneda)}` : ''}{c.proximo_reajuste ? ` · reajuste previsto el ${fecha(c.proximo_reajuste)}` : ''}. Corredor: {c.corredor.nombre}{c.corredor.telefono && <> · <a href={wa(c.corredor.telefono, `Hola, te escribo por ${c.propiedad}.`)} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}{c.corredor.email && <> · <a href={`mailto:${c.corredor.email}`}>correo</a></>}</p>
          </section>
        );
      })}
      {ped && <Dialogo p={ped} cerrar={(ok) => { setPed(null); if (ok) { cargar(); refrescar(); } }} />}
    </div>
  );
}
