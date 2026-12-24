import type { Cobro, Moneda } from '@/lib/tipos';
import { CONCEPTO } from '@/lib/tipos';
const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const uf = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const pesos = (n: number | null | undefined) => (n == null ? '—' : clp.format(Math.round(n)));
export const monto = (n: number, m: Moneda) => (m === 'UF' ? `UF ${uf.format(n)}` : pesos(n));

const d = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z');
export const fecha = (iso: string | null | undefined) => (iso ? d(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
export const mes = (iso: string) => d(iso).toLocaleDateString('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' de ', ' ');
export const hoyCL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
export function sumarDias(iso: string, n: number) { const x = d(iso); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
export const dias = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / 86400000);
export function cuando(iso: string, hoy: string) {
  const n = dias(hoy, iso);
  if (n === 0) return 'hoy'; if (n === 1) return 'mañana'; if (n === -1) return 'ayer';
  return n > 0 ? `en ${n} días` : `hace ${-n} días`;
}
export const nombreCobro = (c: Pick<Cobro, 'concepto' | 'descripcion' | 'periodo'>) =>
  c.concepto === 'arriendo' ? `Arriendo ${mes(c.periodo)}` : c.descripcion ? `${CONCEPTO[c.concepto]}: ${c.descripcion}` : CONCEPTO[c.concepto];

/** Lee un número escrito a la chilena: 1.250.000 · 15,5 · 15.5. Devuelve null si no se entiende. */
export function numero(t: string, m: Moneda = 'CLP'): number | null {
  let s = t.replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (m === 'CLP' || (s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export const wa = (tel: string, texto: string) => `https://wa.me/${tel.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
