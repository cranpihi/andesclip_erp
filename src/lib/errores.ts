// Mensajes claros para los errores que lanzan las funciones de la base.
const ERRORES: Record<string, string> = {
  sin_sesion: 'Tu sesión venció. Vuelve a ingresar.',
  'JWT expired': 'Tu sesión venció. Vuelve a ingresar.',
  sin_permiso: 'No tienes permiso para hacer esto.',
  erp_solo_corredores: 'Administrar arriendos es para cuentas de corredor o corredora.',
  erp_contrato_no_existe: 'No encontramos ese contrato o no puedes modificarlo.',
  erp_contrato_terminado: 'Este contrato ya terminó.',
  erp_propiedad_invalida: 'Escribe la dirección o el nombre de la propiedad.',
  erp_nombres_invalidos: 'Escribe el nombre del arrendatario y del propietario.',
  erp_dia_invalido: 'El día de pago debe estar entre 1 y 28.',
  erp_fecha_pago: 'La fecha no puede ser futura ni de hace más de un año.',
  erp_fecha_invalida: 'Revisa las fechas.',
  erp_monto_invalido: 'Revisa el monto.',
  erp_comision_invalida: 'La comisión debe estar entre 0 y 50 %.',
  erp_primer_cobro_invalido: 'El primer mes a cobrar no puede ser anterior al inicio del contrato ni de hace más de un año.',
  erp_limite_contratos: 'Llegaste al máximo de contratos.',
  erp_cobro_con_pagos: 'Este cobro ya tiene pagos. Revierte el pago antes de cambiarlo.',
  erp_cobro_anulado: 'Este cobro está anulado.',
  erp_sin_uf: 'No tenemos el valor de la UF para esa fecha. Intenta más tarde.',
  erp_pago_excede: 'El monto supera lo que falta por pagar.',
  erp_pago_liquidado: 'Este pago ya se liquidó al propietario. Anula primero la liquidación.',
  erp_pago_resuelto: 'Este pago ya fue revisado.',
  erp_nada_que_liquidar: 'No hay arriendos cobrados por liquidar.',
  erp_monto_cambio: 'Entró otro pago mientras revisabas. Recarga y vuelve a confirmar.',
  erp_descuento_excede: 'Los descuentos superan lo cobrado.',
  erp_falta_detalle: 'Explica a qué corresponden los descuentos.',
  erp_ya_informado: 'Ya informaste un pago. Espera a que tu corredor lo confirme.',
  limite_diario: 'Llegaste al límite de hoy. Intenta mañana.',
  email_invalido: 'El correo no es válido. Revisa que esté bien escrito.',
  telefono_invalido: 'El teléfono no es válido. Usa un celular chileno (ej. 9 1234 5678).',
  rut_invalido: 'El RUT no es válido. Revisa el dígito verificador.',
  moneda_invalida: 'Elige UF o pesos.',
  datos_invalidos: 'Revisa los datos.',
  'Invalid login credentials': 'El correo o la clave no son correctos.',
  'Email not confirmed': 'Confirma tu correo con el enlace que te envió AndesClip.',
  'Could not find the function': 'El ERP todavía no está activado en la base de datos.',
};
export function mensajeError(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  const k = Object.keys(ERRORES).find((c) => m.includes(c));
  return k ? ERRORES[k] : 'No pudimos completar la acción. Intenta de nuevo.';
}
