export type Moneda = 'UF' | 'CLP';
export type EstadoCobro = 'pendiente' | 'parcial' | 'atrasado' | 'por_confirmar' | 'pagado' | 'anulado';
export type Cobro = {
  id: string; contrato_id: string; concepto: string; descripcion: string | null; periodo: string; vence_el: string; moneda: Moneda; monto: number;
  clp: number | null; estimado: boolean; pagado: number; informado: number; saldo: number | null; estado: EstadoCobro; rechazo?: string | null;
};
export type Pago = {
  id: string; cobro_id: string; monto: number; pagado_el: string; medio: string; referencia: string | null; estado: 'informado' | 'confirmado' | 'rechazado';
  motivo_rechazo: string | null; liquidacion_id: string | null; creado_en: string; del_arrendatario: boolean;
};
export type Liquidacion = { id: string; cobrado: number; comision: number; iva: number; descuentos: number; detalle: string | null; neto: number; transferida_el: string; referencia: string | null };
export type ContratoFila = {
  id: string; propiedad: string; comuna: string | null; arr_nombre: string; arr_telefono: string | null; prop_nombre: string; moneda: Moneda; renta: number; dia_pago: number;
  inicio: string; termino: string | null; renovacion_auto: boolean; proximo_reajuste: string | null; estado: 'vigente' | 'terminado'; mio: boolean; corredor: string | null; por_liquidar: number;
};
export type Contrato = Omit<ContratoFila, 'mio' | 'corredor' | 'por_liquidar'> & {
  aviso_id: string | null; arr_email: string | null; arr_rut: string | null; prop_email: string | null; prop_telefono: string | null; prop_rut: string | null;
  garantia: number | null; comision_pct: number; comision_iva: boolean; instrucciones_pago: string | null; notas: string | null; terminado_el: string | null; primer_cobro: string;
};
export type PanelDatos = { usa: boolean; hoy: string; uf: number | null; contratos: ContratoFila[]; cobros: Cobro[] };
export type Detalle = {
  hoy: string; uf: number | null; mio: boolean; contrato: Contrato; cobros: Cobro[]; pagos: Pago[]; liquidaciones: Liquidacion[];
  por_liquidar: { cobrado: number; comision: number; iva: number };
};
export type Compromiso = {
  id: string; papel: 'arrendatario' | 'propietario'; propiedad: string; comuna: string | null; estado: 'vigente' | 'terminado'; moneda: Moneda; renta: number; dia_pago: number;
  inicio: string; termino: string | null; renovacion_auto: boolean; proximo_reajuste: string | null; garantia: number | null;
  corredor: { nombre: string; telefono: string | null; email: string | null }; instrucciones_pago: string | null; arrendatario: string | null;
  cobros: Cobro[]; liquidaciones: Liquidacion[] | null;
};
export const CONCEPTO: Record<string, string> = { arriendo: 'Arriendo', gasto_comun: 'Gasto común', servicio: 'Servicios', reparacion: 'Reparación', otro: 'Otro cobro' };
export const MEDIO: Record<string, string> = { transferencia: 'Transferencia', deposito: 'Depósito', efectivo: 'Efectivo', cheque: 'Cheque', otro: 'Otro' };
export const ESTADO: Record<EstadoCobro, { t: string; c: string }> = {
  pendiente: { t: 'Pendiente', c: '' }, parcial: { t: 'Pago parcial', c: 'info' }, atrasado: { t: 'Atrasado', c: 'bad' },
  por_confirmar: { t: 'Por confirmar', c: 'warn' }, pagado: { t: 'Pagado', c: 'ok' }, anulado: { t: 'Anulado', c: '' },
};
