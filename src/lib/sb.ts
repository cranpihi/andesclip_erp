import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/env';
import { mensajeError } from '@/lib/errores';

/** Mismo proyecto Supabase que AndesClip: la cuenta y la clave son las del portal. */
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/** Llama a una función de la base y lanza un mensaje listo para mostrar si falla. */
export async function rpc<T>(nombre: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw new Error(mensajeError(error));
  return data as T;
}
