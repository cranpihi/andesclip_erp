// La llave "anon" es pública por diseño: los datos se protegen con RLS en la base, no ocultando esta llave.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://icyadcdizehwxnzrltxb.supabase.co';
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImljeWFkY2RpemVod3huenJsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5MTE2ODUsImV4cCI6MjEwOTQ4NzY4NX0.FZRRpTs7EOLmnFCu9CeBSVP4Tiye9kzAEArl-O2LUjI';
export const PORTAL_URL = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://andesclip.cl').replace(/\/$/, '');
