// Validación de RUT chileno (módulo 11) y teléfono celular, para avisar de inmediato en los formularios.
// La base de datos vuelve a validar todo: esto solo evita viajes de ida y vuelta.
export function rutValido(texto: string): boolean {
  const c = texto.replace(/[^0-9kK]/g, '').toUpperCase();
  if (c.length < 8 || c.length > 9) return false;
  const cuerpo = c.slice(0, -1);
  let suma = 0, mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) { suma += Number(cuerpo[i]) * mult; mult = mult === 7 ? 2 : mult + 1; }
  const r = 11 - (suma % 11);
  const dv = r === 11 ? '0' : r === 10 ? 'K' : String(r);
  return c.slice(-1) === dv;
}

export function celularValido(texto: string): boolean {
  let d = texto.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('56')) d = d.slice(2);
  return d.length === 9 && d.startsWith('9');
}
