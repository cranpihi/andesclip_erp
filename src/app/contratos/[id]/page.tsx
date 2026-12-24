'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { rpc } from '@/lib/sb';
import { useSesion } from '@/components/Marco';
import Dialogo, { type Pedido } from '@/components/Dialogo';
import { fecha, monto, nombreCobro, numero, pesos, sumarDias, wa } from '@/lib/formato';
import { CONCEPTO, ESTADO, MEDIO, type Cobro, type Detalle, type Pago } from '@/lib/tipos';

export default function ContratoPagina() {
  const { id } = useParams<{ id: string }>();
  const { refrescar } = useSesion();
  const [d, setD] = useState<Detalle | null>(null);
  const [err, setErr] = useState('');
  const [ped, setPed] = useState<Pedido | null>(null);
  const [todos, setTodos] = useState(false);
  const cargar = useCallback(() => rpc<Detalle>('erp_contrato', { p_id: id }).then((x) => { setD(x); setErr(''); }, (e: Error) => setErr(e.message)), [id]);
  useEffect(() => { cargar(); }, [cargar]);
  if (err) return <div className="msg bad" role="alert">{err} <Link href="/contratos">Volver a contratos</Link></div>;
  if (!d) return <p className="muted" role="status">Cargando…</p>;
  const { contrato: c, hoy, mio } = d;
  const vig = c.estado === 'vigente';
  const pl = d.por_liquidar;
  const cierre = (hecho: boolean) => { setPed(null); if (hecho) { cargar(); refrescar(); } };

  const registrar = (q: Cobro) => setPed({
    titulo: 'Registrar pago', texto: `${nombreCobro(q)} · faltan ${pesos(q.saldo)}${q.estimado ? ' con la UF de hoy' : ''}`, boton: 'Registrar pago',
    campos: [
      { k: 'monto', t: 'Monto en pesos', tipo: 'monto', ini: String(q.saldo ?? '') }, { k: 'fecha', t: 'Fecha del pago', tipo: 'date', ini: hoy, max: hoy, ayuda: q.moneda === 'UF' ? 'Si se pagó antes del vencimiento, se usa la UF de ese día.' : undefined },
      { k: 'medio', t: 'Medio', tipo: 'select', ini: 'transferencia', ops: MEDIO }, { k: 'ref', t: 'N.º de operación', opcional: true, largo: 80 },
    ],
    accion: (v) => rpc('erp_registrar_pago', { p_cobro: q.id, p_monto: numero(v.monto), p_fecha: v.fecha, p_medio: v.medio, p_ref: v.ref }),
  });
  const confirmar = (g: Pago) => setPed({ titulo: 'Confirmar pago', texto: `Confirma solo si ya viste ${pesos(g.monto)} en tu cuenta.`, boton: 'Confirmar pago', accion: () => rpc('erp_resolver_pago', { p_pago: g.id, p_ok: true }) });
  const rechazar = (g: Pago) => setPed({
    titulo: g.estado === 'informado' ? 'Rechazar pago' : 'Revertir pago', peligro: true, boton: g.estado === 'informado' ? 'Rechazar pago' : 'Revertir pago', texto: `${pesos(g.monto)} volverá a quedar pendiente. El arrendatario verá el motivo.`,
    campos: [{ k: 'motivo', t: 'Motivo', largo: 200 }], accion: (v) => rpc('erp_resolver_pago', { p_pago: g.id, p_ok: false, p_motivo: v.motivo }),
  });
  const ajustar = (q: Cobro) => setPed({
    titulo: 'Ajustar monto', texto: `${nombreCobro(q)}. Útil para cobrar un mes proporcional; no cambia la renta del contrato.`, boton: 'Guardar monto',
    campos: [{ k: 'monto', t: q.moneda === 'UF' ? 'Monto en UF' : 'Monto en pesos', tipo: 'monto', ini: String(q.monto).replace('.', ',') }],
    accion: (v) => rpc('erp_editar_cobro', { p_cobro: q.id, p_monto: numero(v.monto, q.moneda) }),
  });
  const anular = (q: Cobro) => setPed({ titulo: 'Anular cobro', texto: `${nombreCobro(q)} dejará de cobrarse. No se puede reactivar.`, boton: 'Anular cobro', peligro: true, accion: () => rpc('erp_editar_cobro', { p_cobro: q.id, p_monto: null, p_anular: true }) });
  const agregar = () => setPed({
    titulo: 'Agregar cobro', texto: 'Para gastos comunes, cuentas o reparaciones a cargo del arrendatario. No entran en la liquidación del propietario.', boton: 'Agregar cobro',
    campos: [{ k: 'concepto', t: 'Concepto', tipo: 'select', ini: 'gasto_comun', ops: Object.fromEntries(Object.entries(CONCEPTO).filter(([k]) => k !== 'arriendo')) }, { k: 'desc', t: 'Detalle', opcional: true, largo: 160 }, { k: 'monto', t: 'Monto en pesos', tipo: 'monto' }, { k: 'vence', t: 'Vence el', tipo: 'date', ini: sumarDias(hoy, 7) }],
    accion: (v) => rpc('erp_agregar_cobro', { p_contrato: c.id, p_concepto: v.concepto, p_descripcion: v.desc, p_monto: numero(v.monto), p_vence: v.vence }),
  });
  const reajustar = () => setPed({
    titulo: 'Reajustar renta', texto: `Hoy es ${monto(c.renta, c.moneda)}. Cambian los cobros sin pagos desde el mes que elijas.`, boton: 'Guardar nueva renta',
    campos: [{ k: 'renta', t: c.moneda === 'UF' ? 'Nueva renta en UF' : 'Nueva renta en pesos', tipo: 'monto' }, { k: 'desde', t: 'Desde el mes de', tipo: 'date', ini: hoy, max: sumarDias(hoy, 35) }, { k: 'prox', t: 'Próximo reajuste', tipo: 'date', opcional: true, min: hoy }],
    accion: (v) => rpc('erp_reajustar', { p_contrato: c.id, p_renta: numero(v.renta, c.moneda), p_desde: v.desde, p_proximo: v.prox || null }),
  });
  const terminar = () => setPed({
    titulo: 'Terminar contrato', texto: 'Se dejan de crear cobros y se anulan los arriendos de meses posteriores que no tengan pagos. No se puede deshacer.', boton: 'Terminar contrato', peligro: true,
    campos: [{ k: 'f', t: 'Fecha de término', tipo: 'date', ini: hoy, max: hoy, min: c.inicio }], accion: (v) => rpc('erp_terminar_contrato', { p_contrato: c.id, p_fecha: v.f }),
  });
  const liquidar = () => setPed({
    titulo: 'Liquidar al propietario', texto: `Haz la transferencia a ${c.prop_nombre} y regístrala aquí. El ERP no mueve dinero.`, boton: 'Registrar liquidación',
    campos: [{ k: 'desc', t: 'Descuentos en pesos', tipo: 'monto', opcional: true, ayuda: 'Por ejemplo, una reparación que pagaste tú.' }, { k: 'det', t: 'Detalle de los descuentos', opcional: true, largo: 300 }, { k: 'f', t: 'Fecha de la transferencia', tipo: 'date', ini: hoy, max: hoy }, { k: 'ref', t: 'N.º de operación', opcional: true, largo: 80 }],
    resumen: (v) => { const x = numero(v.desc) ?? 0; return <dl className="cuenta"><div><dt>Arriendo cobrado</dt><dd>{pesos(pl.cobrado)}</dd></div><div><dt>Comisión</dt><dd>−{pesos(pl.comision)}</dd></div>{pl.iva > 0 && <div><dt>IVA de la comisión</dt><dd>−{pesos(pl.iva)}</dd></div>}{x > 0 && <div><dt>Descuentos</dt><dd>−{pesos(x)}</dd></div>}<div className="tot"><dt>A transferir</dt><dd>{pesos(pl.cobrado - pl.comision - pl.iva - x)}</dd></div></dl>; },
    accion: (v) => rpc('erp_liquidar', { p_contrato: c.id, p_esperado: pl.cobrado, p_descuentos: numero(v.desc) ?? 0, p_detalle: v.det, p_fecha: v.f, p_ref: v.ref }),
  });
  const recordar = (q: Cobro) => wa(c.arr_telefono as string, `Hola ${c.arr_nombre.split(' ')[0]}, te recuerdo el pago de ${nombreCobro(q).toLowerCase()} de ${c.propiedad}: ${pesos(q.saldo)}, con vencimiento el ${fecha(q.vence_el)}. Puedes informar tu pago aquí: ${location.origin}/compromisos`);

  // Primero lo que se debe, del más antiguo al más nuevo; después el historial.
  const abiertos = d.cobros.filter((q) => q.estado !== 'pagado' && q.estado !== 'anulado').sort((a, b) => a.vence_el.localeCompare(b.vence_el));
  const cerrados = d.cobros.filter((q) => q.estado === 'pagado' || q.estado === 'anulado');
  const tarjeta = (q: Cobro) => {
    const pagos = d.pagos.filter((g) => g.cobro_id === q.id); const vivos = pagos.some((g) => g.estado !== 'rechazado'); const e = ESTADO[q.estado];
    const debe = ['pendiente', 'parcial', 'atrasado'].includes(q.estado);
    return (
      <li key={q.id} className="cobro">
        <div className="co-h"><div><strong>{nombreCobro(q)}</strong><small>Vence {fecha(q.vence_el)}</small></div><div className="li-r"><b>{pesos(q.clp)}</b><span className={`tag ${e.c}`}>{e.t}</span></div></div>
        {q.moneda === 'UF' && <small>{monto(q.monto, 'UF')}{q.estimado ? ', estimado con la UF de hoy' : ''}</small>}
        {q.pagado > 0 && Number(q.saldo) > 0 && <small>Pagado {pesos(q.pagado)} · faltan {pesos(q.saldo)}</small>}
        {pagos.map((g) => (
          <div key={g.id} className={`pago ${g.estado}`}>
            <span>{pesos(g.monto)} · {MEDIO[g.medio]} · {fecha(g.pagado_el)}{g.referencia ? ` · N.º ${g.referencia}` : ''}
              <small>{g.estado === 'informado' ? 'Informado por el arrendatario' : g.estado === 'rechazado' ? `Rechazado${g.motivo_rechazo ? `: ${g.motivo_rechazo}` : ''}` : g.liquidacion_id ? 'Confirmado y liquidado' : 'Confirmado'}</small></span>
            {mio && g.estado === 'informado' && <span className="acc"><button className="btn sm acc" onClick={() => confirmar(g)}>Confirmar</button><button className="btn sm ghost" onClick={() => rechazar(g)}>Rechazar</button></span>}
            {mio && g.estado === 'confirmado' && !g.liquidacion_id && <button className="link" onClick={() => rechazar(g)}>Revertir</button>}
          </div>
        ))}
        {mio && debe && <div className="acc">
          <button className="btn sm" onClick={() => registrar(q)}>Registrar pago</button>
          {c.arr_telefono && <a className="btn sm ghost" href={recordar(q)} target="_blank" rel="noopener noreferrer">Recordar por WhatsApp</a>}
          {!vivos && <><button className="link" onClick={() => ajustar(q)}>Ajustar monto</button><button className="link" onClick={() => anular(q)}>Anular</button></>}
        </div>}
      </li>
    );
  };
  return (
    <div className="stack">
      <Link href="/contratos">← Contratos</Link>
      <div className="cab"><div><h1>{c.propiedad}</h1><p className="muted">{c.comuna ? `${c.comuna} · ` : ''}{monto(c.renta, c.moneda)} al mes · paga el día {c.dia_pago}</p></div><span className={`tag ${vig ? 'ok' : ''}`}>{vig ? 'Vigente' : `Terminado el ${fecha(c.terminado_el)}`}</span></div>
      {!mio && <div className="msg info">Este contrato es de otra persona de tu equipo. Puedes verlo, pero no modificarlo.</div>}
      {pl.cobrado > 0 && <div className="card liq"><div><strong>{pesos(pl.cobrado - pl.comision - pl.iva)} por transferir a {c.prop_nombre}</strong><small>Cobrado {pesos(pl.cobrado)}, menos comisión {pesos(pl.comision + pl.iva)}{pl.iva > 0 ? ' con IVA' : ''}</small></div>{mio && <button className="btn acc" onClick={liquidar}>Liquidar</button>}</div>}
      <div className="dos">
        <div className="stack">
          <section><div className="cab"><h2>Por cobrar</h2>{mio && <button className="btn sm ghost" onClick={agregar}>Agregar cobro</button>}</div>
            {abiertos.length ? <ul className="cobros">{abiertos.map(tarjeta)}</ul> : <p className="muted">No hay cobros pendientes.</p>}</section>
          {cerrados.length > 0 && <section><h2>Historial</h2><ul className="cobros">{(todos ? cerrados : cerrados.slice(0, 3)).map(tarjeta)}</ul>{cerrados.length > 3 && <button className="link" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${cerrados.length}`}</button>}</section>}
          {d.liquidaciones.length > 0 && <section><h2>Liquidaciones</h2><ul className="cobros">{d.liquidaciones.map((l) => (
            <li key={l.id} className="cobro"><div className="co-h"><div><strong>{pesos(l.neto)}</strong><small>Transferida el {fecha(l.transferida_el)}{l.referencia ? ` · N.º ${l.referencia}` : ''}</small></div>
              {mio && <button className="link" onClick={() => setPed({ titulo: 'Anular liquidación', texto: 'Los pagos vuelven a quedar por liquidar. Esto no revierte la transferencia del banco.', boton: 'Anular liquidación', peligro: true, accion: () => rpc('erp_anular_liquidacion', { p_id: l.id }) })}>Anular</button>}</div>
              <small>Cobrado {pesos(l.cobrado)} · comisión {pesos(l.comision)}{l.iva > 0 ? ` · IVA ${pesos(l.iva)}` : ''}{l.descuentos > 0 ? ` · descuentos ${pesos(l.descuentos)} (${l.detalle})` : ''}</small></li>))}</ul></section>}
        </div>
        <aside className="stack">
          {([['Arrendatario', c.arr_nombre, c.arr_email, c.arr_telefono, c.arr_rut], ['Propietario', c.prop_nombre, c.prop_email, c.prop_telefono, c.prop_rut]] as const).map(([t, n, e, f, r]) => (
            <div key={t} className="card ficha"><h3>{t}</h3><strong>{n}</strong>{r && <span>{r}</span>}{e ? <a href={`mailto:${e}`}>{e}</a> : <span className="muted">Sin correo: no podrá ver sus compromisos</span>}{f && <a href={wa(f, '')} target="_blank" rel="noopener noreferrer">{f}</a>}</div>
          ))}
          <div className="card ficha"><h3>Contrato</h3><span>Inicio: {fecha(c.inicio)}</span><span>Término: {c.termino ? `${fecha(c.termino)}${c.renovacion_auto ? ', se renueva' : ''}` : 'indefinido'}</span>{c.garantia != null && <span>Garantía: {monto(c.garantia, c.moneda)}</span>}<span>Comisión: {String(c.comision_pct).replace('.', ',')} %{c.comision_iva ? ' + IVA' : ''}</span>{c.proximo_reajuste && <span>Reajuste: {fecha(c.proximo_reajuste)}</span>}{c.notas && <p className="notas">{c.notas}</p>}
            {mio && <div className="acc"><Link className="btn sm ghost" href={`/contratos/${c.id}/editar`}>Editar</Link>{vig && <><button className="btn sm ghost" onClick={reajustar}>Reajustar renta</button><button className="btn sm bad" onClick={terminar}>Terminar</button></>}</div>}</div>
        </aside>
      </div>
      {ped && <Dialogo p={ped} cerrar={cierre} />}
    </div>
  );
}
