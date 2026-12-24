-- ERP de corredores para AndesClip: administración de arriendos (contratos, cobros, pagos y liquidaciones al propietario).
-- Vive en el proyecto Supabase de AndesClip, en su propio esquema «erp». Solo agrega objetos: no cambia nada existente.
--
--   corredor ──▶ contratos ──(cron diario)──▶ cobros ──▶ pagos ──▶ liquidaciones ──▶ propietario
--                                                         ▲
--   arrendatario (por su correo confirmado) ─ informa ────┘
--
-- Permisos:
--   · El esquema erp no está expuesto en la API: nadie lee ni escribe las tablas directo. Todo pasa por las funciones public.erp_*.
--   · Cada corredor gestiona lo suyo. El administrador de la corredora ve lo de su equipo, en solo lectura.
--   · Arrendatario y propietario ven solo lo que les corresponde, con mis_compromisos().
--   · La administración de AndesClip no ve estos datos (por eso se usa usuarios_visibles y no puede_ver_usuario).
-- UF: un cobro en UF se convierte con la UF del día de vencimiento (antes de esa fecha, con la última conocida: es un
-- estimado). Al registrarse un pago, el monto en pesos queda fijo con la UF del menor día entre el vencimiento y el pago.
-- Depende de (AndesClip): auth.users, profiles, avisos, miembros_empresa, notificaciones, indicadores_valores, usuarios_visibles(),
-- run_valido, rut_formato, telefono_cl, texto_limpio, iva_cl.

create schema if not exists erp;
revoke all on schema erp from public, anon, authenticated;

create table erp.contratos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  aviso_id uuid references public.avisos (id) on delete set null,
  propiedad text not null check (length(propiedad) between 5 and 160),
  comuna text check (length(comuna) <= 80),
  arr_nombre text not null check (length(arr_nombre) between 3 and 120),
  arr_email text check (arr_email = lower(arr_email) and length(arr_email) <= 254),
  arr_telefono text check (arr_telefono ~ '^\+569[0-9]{8}$'),
  arr_rut text check (arr_rut is null or public.run_valido(arr_rut)),
  prop_nombre text not null check (length(prop_nombre) between 3 and 120),
  prop_email text check (prop_email = lower(prop_email) and length(prop_email) <= 254),
  prop_telefono text check (prop_telefono ~ '^\+569[0-9]{8}$'),
  prop_rut text check (prop_rut is null or public.run_valido(prop_rut)),
  moneda text not null check (moneda in ('UF', 'CLP')),
  renta numeric not null check (renta > 0 and renta <= 100000000),
  dia_pago int not null check (dia_pago between 1 and 28),
  inicio date not null,
  termino date,
  renovacion_auto boolean not null default true,
  primer_cobro date not null check (extract(day from primer_cobro) = 1),
  garantia numeric check (garantia >= 0),
  comision_pct numeric not null default 0 check (comision_pct between 0 and 50),
  comision_iva boolean not null default false,
  proximo_reajuste date,
  instrucciones_pago text check (length(instrucciones_pago) <= 500),
  notas text check (length(notas) <= 1000),
  estado text not null default 'vigente' check (estado in ('vigente', 'terminado')),
  terminado_el date,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (termino is null or termino > inicio)
);
create index contratos_user_idx on erp.contratos (user_id, estado);
create index contratos_arr_idx on erp.contratos (arr_email) where arr_email is not null;
create index contratos_prop_idx on erp.contratos (prop_email) where prop_email is not null;

create table erp.cobros (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references erp.contratos (id) on delete cascade,
  concepto text not null check (concepto in ('arriendo', 'gasto_comun', 'servicio', 'reparacion', 'otro')),
  descripcion text check (length(descripcion) <= 160),
  periodo date not null check (extract(day from periodo) = 1),
  vence_el date not null,
  moneda text not null check (moneda in ('UF', 'CLP')),
  monto numeric not null check (monto > 0),
  clp_fijo numeric check (clp_fijo > 0),
  anulado_en timestamptz,
  creado_en timestamptz not null default now()
);
create unique index cobros_arriendo_uq on erp.cobros (contrato_id, periodo) where concepto = 'arriendo';
create index cobros_contrato_idx on erp.cobros (contrato_id, vence_el);

create table erp.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references erp.contratos (id) on delete cascade,
  cobrado numeric not null,
  comision numeric not null,
  iva numeric not null,
  descuentos numeric not null default 0 check (descuentos >= 0),
  detalle text check (length(detalle) <= 300),
  neto numeric not null check (neto >= 0),
  transferida_el date not null,
  referencia text check (length(referencia) <= 80),
  creada_en timestamptz not null default now()
);
create index liquidaciones_contrato_idx on erp.liquidaciones (contrato_id, transferida_el desc);

create table erp.pagos (
  id uuid primary key default gen_random_uuid(),
  cobro_id uuid not null references erp.cobros (id) on delete cascade,
  monto numeric not null check (monto > 0 and monto = round(monto)),
  pagado_el date not null,
  medio text not null check (medio in ('transferencia', 'deposito', 'efectivo', 'cheque', 'otro')),
  referencia text check (length(referencia) <= 80),
  estado text not null check (estado in ('informado', 'confirmado', 'rechazado')),
  motivo_rechazo text check (length(motivo_rechazo) <= 200),
  registrado_por uuid references auth.users (id) on delete set null,
  liquidacion_id uuid references erp.liquidaciones (id) on delete set null,
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz
);
create index pagos_cobro_idx on erp.pagos (cobro_id);
create index pagos_liquidacion_idx on erp.pagos (liquidacion_id);

-- Sin políticas ni permisos: segunda barrera por si algún día se expone el esquema.
alter table erp.contratos enable row level security;
alter table erp.cobros enable row level security;
alter table erp.pagos enable row level security;
alter table erp.liquidaciones enable row level security;

-- ===== Ayudas =====
create or replace function erp.hoy() returns date language sql stable set search_path = public as $$
  select (now() at time zone 'America/Santiago')::date
$$;

create or replace function erp.tope(p_moneda text) returns numeric language sql immutable set search_path = public as $$
  select case p_moneda when 'UF' then 10000 else 100000000 end
$$;

create or replace function erp.uf(p_fecha date) returns numeric
language sql stable security definer set search_path = public as $$
  select v.valor from public.indicadores_valores v
  where v.codigo = 'uf' and v.fecha <= least(p_fecha, erp.hoy()) order by v.fecha desc limit 1
$$;

create or replace function erp.a_clp(p_monto numeric, p_moneda text, p_fecha date) returns numeric
language sql stable set search_path = public as $$
  select case when p_moneda = 'CLP' then round(p_monto) else round(p_monto * erp.uf(p_fecha)) end
$$;

-- Correo confirmado de quien llama. Sale de auth.users, no de profiles, porque el perfil lo puede editar la persona.
create or replace function erp.mi_correo() returns text
language sql stable security definer set search_path = public, auth as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function erp.puede_usar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.status = 'activo'
    and (p.rol in ('corredor_persona', 'corredor_empresa', 'admin') or exists (select 1 from public.miembros_empresa m where m.user_id = p.user_id)))
$$;

-- Cobros con su monto en pesos, lo pagado y el estado ya calculado.
create view erp.cobros_v with (security_invoker = true) as
select x.*, greatest(x.clp - x.pagado, 0) as saldo,
  case when x.anulado_en is not null then 'anulado'
       when x.clp is not null and x.pagado >= x.clp then 'pagado'
       when x.informado > 0 then 'por_confirmar'
       when x.vence_el < erp.hoy() then 'atrasado'
       when x.pagado > 0 then 'parcial'
       else 'pendiente' end as estado
from (
  select q.id, q.contrato_id, q.concepto, q.descripcion, q.periodo, q.vence_el, q.moneda, q.monto, q.anulado_en,
    coalesce(q.clp_fijo, erp.a_clp(q.monto, q.moneda, q.vence_el)) as clp,
    (q.moneda = 'UF' and q.clp_fijo is null and q.vence_el > erp.hoy()) as estimado,
    coalesce((select sum(p.monto) from erp.pagos p where p.cobro_id = q.id and p.estado = 'confirmado'), 0) as pagado,
    coalesce((select sum(p.monto) from erp.pagos p where p.cobro_id = q.id and p.estado = 'informado'), 0) as informado
  from erp.cobros q) x;

-- Notificación en la campana de quien tenga ese correo confirmado (si no tiene cuenta, no pasa nada).
create or replace function erp.avisar(p_user uuid, p_email text, p_titulo text, p_cuerpo text, p_enlace text, p_clave text) returns void
language sql security definer set search_path = public, auth as $$
  insert into public.notificaciones (user_id, tipo, titulo, cuerpo, enlace, clave)
  select u.id, 'sistema', p_titulo, p_cuerpo, p_enlace, p_clave || ':' || u.id
  from auth.users u join public.profiles p on p.user_id = u.id
  where u.id = p_user or (p_user is null and p_email is not null and lower(u.email) = p_email and u.email_confirmed_at is not null)
  on conflict (clave) do nothing
$$;

create or replace function erp.pesos(p numeric) returns text language sql immutable set search_path = public as $$
  select '$' || replace(to_char(round(p), 'FM999,999,999,990'), ',', '.')
$$;

create or replace function erp.num(p text) returns numeric language plpgsql immutable set search_path = public as $$
begin
  return nullif(btrim(coalesce(p, '')), '')::numeric;
exception when others then raise exception 'erp_monto_invalido';
end $$;
create or replace function erp.fecha(p text) returns date language plpgsql stable set search_path = public as $$
declare d date;
begin
  d := nullif(btrim(coalesce(p, '')), '')::date;
  if d is not null and (d < date '1990-01-01' or d > date '2100-01-01') then raise exception 'x'; end if;
  return d;
exception when others then raise exception 'erp_fecha_invalida';
end $$;

-- Contrato que quien llama puede modificar (solo su dueño). Lo bloquea para serializar cambios.
create or replace function erp.mio(p_contrato uuid) returns erp.contratos
language plpgsql security definer set search_path = public as $$
declare c erp.contratos;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select * into c from erp.contratos where id = p_contrato and user_id = auth.uid() for update;
  if c.id is null then raise exception 'erp_contrato_no_existe'; end if;
  if not erp.puede_usar() then raise exception 'sin_permiso'; end if;
  return c;
end $$;

-- ===== Cobros mensuales =====
-- Crea los cobros de arriendo desde el primer mes hasta el mes que contiene «hoy + 35 días». Se puede repetir sin duplicar.
create or replace function erp.generar_cobros(p_contrato uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into erp.cobros (contrato_id, concepto, periodo, vence_el, moneda, monto)
  select c.id, 'arriendo', m::date, greatest(m::date + (c.dia_pago - 1), c.inicio), c.moneda, c.renta
  from erp.contratos c
  cross join lateral generate_series(c.primer_cobro::timestamp, date_trunc('month', (erp.hoy() + 35)::timestamp), interval '1 month') m
  where c.estado = 'vigente' and (p_contrato is null or c.id = p_contrato)
    and (c.termino is null or c.renovacion_auto or m::date <= c.termino)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ===== Acciones del corredor =====
create or replace function public.erp_guardar_contrato(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u uuid := auth.uid(); v uuid := nullif(p->>'id', '')::uuid; c erp.contratos; n erp.contratos;
  primero date;
begin
  if u is null then raise exception 'sin_sesion'; end if;
  if not erp.puede_usar() then raise exception 'erp_solo_corredores'; end if;
  if v is not null then c := erp.mio(v); end if;

  n.propiedad := public.texto_limpio(p->>'propiedad', 160);
  n.comuna := public.texto_limpio(p->>'comuna', 80);
  n.arr_nombre := public.texto_limpio(p->>'arr_nombre', 120);
  n.prop_nombre := public.texto_limpio(p->>'prop_nombre', 120);
  if length(coalesce(n.propiedad, '')) < 5 then raise exception 'erp_propiedad_invalida'; end if;
  if length(coalesce(n.arr_nombre, '')) < 3 or length(coalesce(n.prop_nombre, '')) < 3 then raise exception 'erp_nombres_invalidos'; end if;
  n.arr_email := nullif(lower(btrim(coalesce(p->>'arr_email', ''))), '');
  n.prop_email := nullif(lower(btrim(coalesce(p->>'prop_email', ''))), '');
  if n.arr_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or n.prop_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido'; end if;
  n.arr_telefono := public.telefono_cl(p->>'arr_telefono');
  n.prop_telefono := public.telefono_cl(p->>'prop_telefono');
  if (n.arr_telefono is null and btrim(coalesce(p->>'arr_telefono', '')) <> '') or (n.prop_telefono is null and btrim(coalesce(p->>'prop_telefono', '')) <> '') then raise exception 'telefono_invalido'; end if;
  n.arr_rut := public.rut_formato(p->>'arr_rut');
  n.prop_rut := public.rut_formato(p->>'prop_rut');
  if (n.arr_rut is not null and not public.run_valido(n.arr_rut)) or (n.prop_rut is not null and not public.run_valido(n.prop_rut))
     or (n.arr_rut is null and btrim(coalesce(p->>'arr_rut', '')) <> '') or (n.prop_rut is null and btrim(coalesce(p->>'prop_rut', '')) <> '') then raise exception 'rut_invalido'; end if;
  n.dia_pago := erp.num(p->>'dia_pago')::int;
  if n.dia_pago is null or n.dia_pago not between 1 and 28 then raise exception 'erp_dia_invalido'; end if;
  n.inicio := erp.fecha(p->>'inicio');
  n.termino := erp.fecha(p->>'termino');
  if n.inicio is null or n.termino <= n.inicio then raise exception 'erp_fecha_invalida'; end if;
  n.renovacion_auto := coalesce((p->>'renovacion_auto')::boolean, true);
  n.garantia := erp.num(p->>'garantia');
  n.comision_pct := coalesce(erp.num(p->>'comision_pct'), 0);
  if n.garantia < 0 then raise exception 'erp_monto_invalido'; end if;
  if n.comision_pct not between 0 and 50 then raise exception 'erp_comision_invalida'; end if;
  n.comision_iva := coalesce((p->>'comision_iva')::boolean, false);
  n.proximo_reajuste := erp.fecha(p->>'proximo_reajuste');
  n.instrucciones_pago := nullif(left(btrim(coalesce(p->>'instrucciones_pago', '')), 500), '');
  n.notas := nullif(left(btrim(coalesce(p->>'notas', '')), 1000), '');
  -- Solo se puede asociar un aviso propio.
  n.aviso_id := nullif(p->>'aviso_id', '')::uuid;
  if n.aviso_id is not null and not exists (select 1 from public.avisos a where a.id = n.aviso_id and a.user_id = u) then raise exception 'sin_permiso'; end if;

  if v is null then
    n.moneda := p->>'moneda';
    n.renta := erp.num(p->>'renta');
    if n.moneda is null or n.moneda not in ('UF', 'CLP') then raise exception 'moneda_invalida'; end if;
    if n.renta is null or n.renta <= 0 or n.renta > erp.tope(n.moneda) then raise exception 'erp_monto_invalido'; end if;
    if n.moneda = 'CLP' then n.renta := round(n.renta); end if;
    primero := date_trunc('month', coalesce(erp.fecha(p->>'primer_cobro'), greatest(n.inicio, erp.hoy()))::timestamp)::date;
    if primero < date_trunc('month', n.inicio::timestamp)::date or primero < erp.hoy() - 400 then raise exception 'erp_primer_cobro_invalido'; end if;
    if (select count(*) from erp.contratos where user_id = u) >= 1000 then raise exception 'erp_limite_contratos'; end if;
    insert into erp.contratos (user_id, aviso_id, propiedad, comuna, arr_nombre, arr_email, arr_telefono, arr_rut, prop_nombre, prop_email, prop_telefono, prop_rut,
      moneda, renta, dia_pago, inicio, termino, renovacion_auto, primer_cobro, garantia, comision_pct, comision_iva, proximo_reajuste, instrucciones_pago, notas)
    values (u, n.aviso_id, n.propiedad, n.comuna, n.arr_nombre, n.arr_email, n.arr_telefono, n.arr_rut, n.prop_nombre, n.prop_email, n.prop_telefono, n.prop_rut,
      n.moneda, n.renta, n.dia_pago, n.inicio, n.termino, n.renovacion_auto, primero, n.garantia, n.comision_pct, n.comision_iva, n.proximo_reajuste, n.instrucciones_pago, n.notas)
    returning id into v;
    perform erp.generar_cobros(v);
  else
    -- La renta, la moneda y el primer mes no se cambian aquí: la renta va por erp_reajustar.
    update erp.contratos set aviso_id = n.aviso_id, propiedad = n.propiedad, comuna = n.comuna,
      arr_nombre = n.arr_nombre, arr_email = n.arr_email, arr_telefono = n.arr_telefono, arr_rut = n.arr_rut,
      prop_nombre = n.prop_nombre, prop_email = n.prop_email, prop_telefono = n.prop_telefono, prop_rut = n.prop_rut,
      dia_pago = n.dia_pago, inicio = n.inicio, termino = n.termino, renovacion_auto = n.renovacion_auto, garantia = n.garantia,
      comision_pct = n.comision_pct, comision_iva = n.comision_iva, proximo_reajuste = n.proximo_reajuste,
      instrucciones_pago = n.instrucciones_pago, notas = n.notas, actualizado_en = now()
    where id = v;
    perform erp.generar_cobros(v);
  end if;
  return v;
end $$;

-- Nueva renta desde un mes: actualiza el contrato y los cobros de arriendo de ese mes en adelante que no tengan pagos.
create or replace function public.erp_reajustar(p_contrato uuid, p_renta numeric, p_desde date, p_proximo date default null) returns integer
language plpgsql security definer set search_path = public as $$
declare c erp.contratos := erp.mio(p_contrato); d date := date_trunc('month', p_desde::timestamp)::date; r numeric; n int;
begin
  if c.estado <> 'vigente' then raise exception 'erp_contrato_terminado'; end if;
  if p_renta is null or p_renta <= 0 or p_renta > erp.tope(c.moneda) then raise exception 'erp_monto_invalido'; end if;
  -- Un cambio que parte más allá de los cobros ya creados cambiaría también los meses intermedios.
  if d is null or d > date_trunc('month', (erp.hoy() + 35)::timestamp)::date then raise exception 'erp_fecha_invalida'; end if;
  r := case when c.moneda = 'CLP' then round(p_renta) else p_renta end;
  update erp.contratos set renta = r, proximo_reajuste = p_proximo, actualizado_en = now() where id = c.id;
  update erp.cobros q set monto = r
  where q.contrato_id = c.id and q.concepto = 'arriendo' and q.periodo >= d and q.anulado_en is null
    and not exists (select 1 from erp.pagos p where p.cobro_id = q.id and p.estado <> 'rechazado');
  get diagnostics n = row_count;
  perform erp.avisar(null, c.arr_email, 'Tu arriendo cambia de valor',
    'La renta de ' || c.propiedad || ' pasa a ' || case c.moneda when 'UF' then 'UF ' || trim(trailing '.' from replace(trim(trailing '0' from to_char(r, 'FM999990.0000')), '.', ',')) else erp.pesos(r) end || ' desde ' || to_char(d, 'MM/YYYY') || '.',
    '/cuenta/compromisos', 'erp-reajuste-' || c.id || '-' || to_char(d, 'YYYYMM') || '-' || r);
  return n;
end $$;

create or replace function public.erp_agregar_cobro(p_contrato uuid, p_concepto text, p_descripcion text, p_monto numeric, p_vence date) returns uuid
language plpgsql security definer set search_path = public as $$
declare c erp.contratos := erp.mio(p_contrato); v uuid;
begin
  if p_concepto is null or p_concepto not in ('gasto_comun', 'servicio', 'reparacion', 'otro') then raise exception 'datos_invalidos'; end if;
  if p_monto is null or p_monto < 1 or p_monto > 100000000 then raise exception 'erp_monto_invalido'; end if;
  if p_vence is null or p_vence < erp.hoy() - 400 or p_vence > erp.hoy() + 400 then raise exception 'erp_fecha_invalida'; end if;
  insert into erp.cobros (contrato_id, concepto, descripcion, periodo, vence_el, moneda, monto)
  values (c.id, p_concepto, public.texto_limpio(p_descripcion, 160), date_trunc('month', p_vence::timestamp)::date, p_vence, 'CLP', round(p_monto)) returning id into v;
  return v;
end $$;

-- Ajusta el monto (ej. primer mes proporcional) o anula un cobro que todavía no tiene pagos.
create or replace function public.erp_editar_cobro(p_cobro uuid, p_monto numeric, p_anular boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare q erp.cobros; c erp.contratos;
begin
  select * into q from erp.cobros where id = p_cobro;
  c := erp.mio(q.contrato_id);
  if exists (select 1 from erp.pagos p where p.cobro_id = q.id and p.estado <> 'rechazado') then raise exception 'erp_cobro_con_pagos'; end if;
  if p_anular then update erp.cobros set anulado_en = now() where id = q.id and anulado_en is null; return; end if;
  if q.anulado_en is not null then raise exception 'erp_cobro_anulado'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > erp.tope(q.moneda) then raise exception 'erp_monto_invalido'; end if;
  update erp.cobros set monto = case when moneda = 'CLP' then greatest(round(p_monto), 1) else p_monto end where id = q.id;
end $$;

-- Núcleo común: valida, fija el monto en pesos y guarda el pago.
create or replace function erp.pago_nuevo(p_cobro uuid, p_monto numeric, p_fecha date, p_medio text, p_ref text, p_estado text) returns uuid
language plpgsql security definer set search_path = public as $$
declare q erp.cobros; total numeric; ya numeric; v uuid;
begin
  select * into q from erp.cobros where id = p_cobro for update;
  if q.anulado_en is not null then raise exception 'erp_cobro_anulado'; end if;
  if p_medio is null or p_medio not in ('transferencia', 'deposito', 'efectivo', 'cheque', 'otro') then raise exception 'datos_invalidos'; end if;
  if p_fecha is null or p_fecha > erp.hoy() or p_fecha < erp.hoy() - 400 then raise exception 'erp_fecha_pago'; end if;
  if p_monto is null or p_monto < 1 then raise exception 'erp_monto_invalido'; end if;
  total := coalesce(q.clp_fijo, erp.a_clp(q.monto, q.moneda, least(q.vence_el, p_fecha)));
  if total is null then raise exception 'erp_sin_uf'; end if;
  select coalesce(sum(monto), 0) into ya from erp.pagos where cobro_id = q.id and estado <> 'rechazado';
  if ya + round(p_monto) > total then raise exception 'erp_pago_excede'; end if;
  update erp.cobros set clp_fijo = total where id = q.id and clp_fijo is null;
  insert into erp.pagos (cobro_id, monto, pagado_el, medio, referencia, estado, registrado_por, resuelto_en)
  values (q.id, round(p_monto), p_fecha, p_medio, public.texto_limpio(p_ref, 80), p_estado, auth.uid(), case when p_estado = 'confirmado' then now() end) returning id into v;
  return v;
end $$;

create or replace function public.erp_registrar_pago(p_cobro uuid, p_monto numeric, p_fecha date, p_medio text, p_ref text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c erp.contratos; v uuid;
begin
  c := erp.mio((select contrato_id from erp.cobros where id = p_cobro));
  v := erp.pago_nuevo(p_cobro, p_monto, p_fecha, p_medio, p_ref, 'confirmado');
  perform erp.avisar(null, c.arr_email, 'Pago registrado', 'Se registró tu pago de ' || erp.pesos(p_monto) || ' por ' || c.propiedad || '.', '/cuenta/compromisos', 'erp-pago-' || v);
  return v;
end $$;

-- Si ya no quedan pagos vivos, el monto en pesos vuelve a calcularse con la UF.
create or replace function erp.soltar_uf(p_cobro uuid) returns void
language sql security definer set search_path = public as $$
  update erp.cobros q set clp_fijo = null where q.id = p_cobro
    and not exists (select 1 from erp.pagos p where p.cobro_id = q.id and p.estado <> 'rechazado')
$$;

-- Confirma o rechaza un pago informado. También sirve para revertir uno confirmado que aún no se liquida.
create or replace function public.erp_resolver_pago(p_pago uuid, p_ok boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare g erp.pagos; c erp.contratos;
begin
  c := erp.mio((select q.contrato_id from erp.pagos p join erp.cobros q on q.id = p.cobro_id where p.id = p_pago));
  select * into g from erp.pagos where id = p_pago for update;
  if g.liquidacion_id is not null then raise exception 'erp_pago_liquidado'; end if;
  if g.estado = 'rechazado' or (p_ok and g.estado <> 'informado') then raise exception 'erp_pago_resuelto'; end if;
  update erp.pagos set estado = case when p_ok then 'confirmado' else 'rechazado' end, resuelto_en = now(),
    motivo_rechazo = case when p_ok then null else public.texto_limpio(p_motivo, 200) end where id = g.id;
  if not p_ok then perform erp.soltar_uf(g.cobro_id); end if;
  perform erp.avisar(null, c.arr_email, case when p_ok then 'Pago confirmado' else 'Tu pago no pudo confirmarse' end,
    erp.pesos(g.monto) || ' por ' || c.propiedad || '.' || case when not p_ok and nullif(btrim(p_motivo), '') is not null then ' Motivo: ' || public.texto_limpio(p_motivo, 200) else '' end,
    '/cuenta/compromisos', 'erp-pago-' || g.id || case when p_ok then '-ok' else '-no' end);
end $$;

-- Liquida al propietario todos los arriendos confirmados que siguen sin liquidar. Los demás conceptos no entran.
create or replace function public.erp_liquidar(p_contrato uuid, p_esperado numeric, p_descuentos numeric, p_detalle text, p_fecha date, p_ref text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c erp.contratos := erp.mio(p_contrato); ids uuid[]; bruto numeric; com numeric; iva numeric; dcto numeric := round(coalesce(p_descuentos, 0)); v uuid;
begin
  select array_agg(p.id), sum(p.monto) into ids, bruto from erp.pagos p join erp.cobros q on q.id = p.cobro_id
  where q.contrato_id = c.id and q.concepto = 'arriendo' and p.estado = 'confirmado' and p.liquidacion_id is null;
  if ids is null then raise exception 'erp_nada_que_liquidar'; end if;
  -- Lo que se vio en pantalla debe ser lo que se liquida: si entró otro pago entremedio, se vuelve a revisar.
  if bruto is distinct from p_esperado then raise exception 'erp_monto_cambio'; end if;
  if p_fecha is null or p_fecha > erp.hoy() or p_fecha < erp.hoy() - 400 then raise exception 'erp_fecha_pago'; end if;
  com := round(bruto * c.comision_pct / 100);
  iva := case when c.comision_iva then round(com * public.iva_cl()) else 0 end;
  if dcto < 0 or bruto - com - iva - dcto < 0 then raise exception 'erp_descuento_excede'; end if;
  if dcto > 0 and length(coalesce(public.texto_limpio(p_detalle, 300), '')) < 3 then raise exception 'erp_falta_detalle'; end if;
  insert into erp.liquidaciones (contrato_id, cobrado, comision, iva, descuentos, detalle, neto, transferida_el, referencia)
  values (c.id, bruto, com, iva, dcto, public.texto_limpio(p_detalle, 300), bruto - com - iva - dcto, p_fecha, public.texto_limpio(p_ref, 80)) returning id into v;
  update erp.pagos set liquidacion_id = v where id = any (ids);
  perform erp.avisar(null, c.prop_email, 'Nueva liquidación de arriendo', erp.pesos(bruto - com - iva - dcto) || ' por ' || c.propiedad || '.', '/cuenta/compromisos', 'erp-liq-' || v);
  return v;
end $$;

create or replace function public.erp_anular_liquidacion(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c erp.contratos;
begin
  c := erp.mio((select contrato_id from erp.liquidaciones where id = p_id));
  delete from erp.liquidaciones where id = p_id;
end $$;

create or replace function public.erp_terminar_contrato(p_contrato uuid, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c erp.contratos := erp.mio(p_contrato);
begin
  if c.estado <> 'vigente' then raise exception 'erp_contrato_terminado'; end if;
  if p_fecha is null or p_fecha < c.inicio or p_fecha > erp.hoy() then raise exception 'erp_fecha_invalida'; end if;
  update erp.contratos set estado = 'terminado', terminado_el = p_fecha, actualizado_en = now() where id = c.id;
  update erp.cobros q set anulado_en = now()
  where q.contrato_id = c.id and q.concepto = 'arriendo' and q.anulado_en is null and q.periodo > p_fecha
    and not exists (select 1 from erp.pagos p where p.cobro_id = q.id and p.estado <> 'rechazado');
end $$;

-- ===== Portal del arrendatario y del propietario =====
create or replace function public.erp_informar_pago(p_cobro uuid, p_monto numeric, p_fecha date, p_medio text, p_ref text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c erp.contratos; correo text := erp.mi_correo(); v uuid;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select k.* into c from erp.cobros q join erp.contratos k on k.id = q.contrato_id where q.id = p_cobro and k.arr_email = correo;
  if c.id is null then raise exception 'erp_contrato_no_existe'; end if;
  perform 1 from erp.cobros where id = p_cobro for update;
  if exists (select 1 from erp.pagos where cobro_id = p_cobro and estado = 'informado') then raise exception 'erp_ya_informado'; end if;
  if (select count(*) from erp.pagos where registrado_por = auth.uid() and creado_en > now() - interval '1 day') >= 20 then raise exception 'limite_diario'; end if;
  v := erp.pago_nuevo(p_cobro, p_monto, p_fecha, p_medio, p_ref, 'informado');
  perform erp.avisar(c.user_id, null, 'Pago por confirmar', c.arr_nombre || ' informó ' || erp.pesos(p_monto) || ' por ' || c.propiedad || '. Revisa tu cuenta y confírmalo.',
    '/cuenta/administracion/' || c.id, 'erp-informado-' || v);
  return v;
end $$;

-- Lo que ve cada persona según su correo confirmado. Al arrendatario no se le muestran la comisión ni los datos de contacto
-- o liquidaciones del propietario; al propietario no se le muestra el contacto del arrendatario.
create or replace function public.mis_compromisos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare correo text := erp.mi_correo();
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  if correo is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x.j order by x.vigente desc, x.creado_en desc) from (
    select (c.estado = 'vigente') as vigente, c.creado_en, jsonb_build_object(
      'id', c.id, 'papel', r.papel, 'propiedad', c.propiedad, 'comuna', c.comuna, 'estado', c.estado,
      'moneda', c.moneda, 'renta', c.renta, 'dia_pago', c.dia_pago, 'inicio', c.inicio, 'termino', c.termino,
      'renovacion_auto', c.renovacion_auto, 'proximo_reajuste', c.proximo_reajuste,
      'corredor', jsonb_build_object('nombre', coalesce(nullif(btrim(concat_ws(' ', p.nombre, p.apellido)), ''), 'Tu corredor'), 'telefono', p.telefono, 'email', p.email),
      'instrucciones_pago', case when r.papel = 'arrendatario' then c.instrucciones_pago end,
      'garantia', c.garantia,
      'arrendatario', case when r.papel = 'propietario' then c.arr_nombre end,
      'cobros', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'concepto', q.concepto, 'descripcion', q.descripcion, 'periodo', q.periodo, 'vence_el', q.vence_el,
          'moneda', q.moneda, 'monto', q.monto, 'clp', q.clp, 'estimado', q.estimado, 'pagado', q.pagado, 'informado', q.informado, 'saldo', q.saldo, 'estado', q.estado,
          'rechazo', case when r.papel = 'arrendatario' then (select g.motivo_rechazo from erp.pagos g where g.cobro_id = q.id and g.estado = 'rechazado' and not exists (
             select 1 from erp.pagos h where h.cobro_id = q.id and h.creado_en > g.creado_en) order by g.creado_en desc limit 1) end) order by q.vence_el desc), '[]'::jsonb)
        from erp.cobros_v q where q.contrato_id = c.id and q.estado <> 'anulado' and (r.papel = 'arrendatario' or q.concepto = 'arriendo')
          and (q.estado <> 'pagado' or q.vence_el > erp.hoy() - 400)),
      'liquidaciones', case when r.papel = 'propietario' then (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'cobrado', l.cobrado, 'comision', l.comision, 'iva', l.iva,
          'descuentos', l.descuentos, 'detalle', l.detalle, 'neto', l.neto, 'transferida_el', l.transferida_el, 'referencia', l.referencia) order by l.transferida_el desc), '[]'::jsonb)
        from erp.liquidaciones l where l.contrato_id = c.id) end) as j
    from erp.contratos c
    cross join lateral (select 'arrendatario' as papel where c.arr_email = correo union all select 'propietario' where c.prop_email = correo) r
    left join public.profiles p on p.user_id = c.user_id) x), '[]'::jsonb);
end $$;

-- Para el menú: si esta persona usa el ERP, si tiene compromisos y cuántos esperan una acción suya.
create or replace function public.erp_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'usa', erp.puede_usar(),
    'por_confirmar', (select count(*) from erp.pagos g join erp.cobros q on q.id = g.cobro_id join erp.contratos c on c.id = q.contrato_id where c.user_id = auth.uid() and g.estado = 'informado'),
    'parte', exists (select 1 from erp.contratos c where erp.mi_correo() in (c.arr_email, c.prop_email)),
    'por_pagar', (select count(*) from erp.cobros_v q join erp.contratos c on c.id = q.contrato_id
                  where c.arr_email = erp.mi_correo() and q.estado in ('pendiente', 'parcial', 'atrasado') and q.vence_el <= erp.hoy() + 5))
$$;

-- ===== Recordatorios diarios =====
create or replace function erp.recordatorios() returns void
language plpgsql security definer set search_path = public as $$
declare r record; h date := erp.hoy(); e text; t text;
begin
  for r in select q.*, c.user_id, c.arr_email, c.arr_nombre, c.propiedad from erp.cobros_v q join erp.contratos c on c.id = q.contrato_id
           where q.estado in ('pendiente', 'parcial', 'atrasado') and q.vence_el between h - 30 and h + 3 loop
    e := case when r.vence_el > h then 'previo' when r.vence_el = h then 'hoy' when r.vence_el > h - 5 then 'atraso1' else 'atraso5' end;
    t := case e when 'previo' then 'Tienes un pago próximo' when 'hoy' then 'Tu pago vence hoy' else 'Tienes un pago atrasado' end;
    perform erp.avisar(null, r.arr_email, t, erp.pesos(r.saldo) || ' por ' || r.propiedad || case when r.vence_el < h then '. Venció el ' else '. Vence el ' end || to_char(r.vence_el, 'DD/MM/YYYY') || '. Si ya pagaste, infórmalo aquí.',
      '/cuenta/compromisos', 'erp-cobro-' || r.id || '-' || e);
    if e like 'atraso%' then
      perform erp.avisar(r.user_id, null, 'Pago atrasado: ' || r.arr_nombre, erp.pesos(r.saldo) || ' por ' || r.propiedad || '. Venció el ' || to_char(r.vence_el, 'DD/MM/YYYY') || '.',
        '/cuenta/administracion/' || r.contrato_id, 'erp-mora-' || r.id || '-' || e);
    end if;
  end loop;
  for r in select * from erp.contratos where estado = 'vigente' loop
    if r.termino between h and h + 60 then
      perform erp.avisar(r.user_id, null, 'Un contrato está por terminar', r.propiedad || ' termina el ' || to_char(r.termino, 'DD/MM/YYYY') || '.', '/cuenta/administracion/' || r.id, 'erp-termino-' || r.id || '-' || r.termino);
    end if;
    if r.proximo_reajuste between h - 15 and h + 15 then
      perform erp.avisar(r.user_id, null, 'Corresponde reajustar una renta', r.propiedad || ': reajuste previsto para el ' || to_char(r.proximo_reajuste, 'DD/MM/YYYY') || '.', '/cuenta/administracion/' || r.id, 'erp-toca-reajuste-' || r.id || '-' || r.proximo_reajuste);
    end if;
  end loop;
end $$;

create or replace function erp.diario() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform erp.generar_cobros(null);
  perform erp.recordatorios();
end $$;

-- ===== Lectura del corredor =====
create or replace function public.erp_panel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare vis uuid[] := public.usuarios_visibles();
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  return jsonb_build_object(
    'usa', erp.puede_usar(), 'hoy', erp.hoy(), 'uf', erp.uf(erp.hoy()),
    'contratos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'propiedad', c.propiedad, 'comuna', c.comuna, 'arr_nombre', c.arr_nombre, 'arr_telefono', c.arr_telefono,
        'prop_nombre', c.prop_nombre, 'moneda', c.moneda, 'renta', c.renta, 'dia_pago', c.dia_pago, 'inicio', c.inicio, 'termino', c.termino, 'renovacion_auto', c.renovacion_auto,
        'proximo_reajuste', c.proximo_reajuste, 'estado', c.estado, 'mio', c.user_id = auth.uid(), 'corredor', p.nombre,
        'por_liquidar', (select coalesce(sum(g.monto), 0) from erp.pagos g join erp.cobros q on q.id = g.cobro_id
                         where q.contrato_id = c.id and q.concepto = 'arriendo' and g.estado = 'confirmado' and g.liquidacion_id is null))
        order by c.estado desc, c.propiedad), '[]'::jsonb)
      from erp.contratos c left join public.profiles p on p.user_id = c.user_id where c.user_id = any (vis)),
    'cobros', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'contrato_id', q.contrato_id, 'concepto', q.concepto, 'descripcion', q.descripcion, 'periodo', q.periodo, 'vence_el', q.vence_el,
        'moneda', q.moneda, 'monto', q.monto, 'clp', q.clp, 'estimado', q.estimado, 'pagado', q.pagado, 'informado', q.informado, 'saldo', q.saldo, 'estado', q.estado) order by q.vence_el), '[]'::jsonb)
      from erp.cobros_v q join erp.contratos c on c.id = q.contrato_id
      where c.user_id = any (vis) and q.estado <> 'anulado' and (q.estado <> 'pagado' or q.vence_el >= date_trunc('month', erp.hoy()::timestamp)::date)));
end $$;

create or replace function public.erp_contrato(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c erp.contratos; bruto numeric; com numeric;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select * into c from erp.contratos where id = p_id and user_id = any (public.usuarios_visibles());
  if c.id is null then raise exception 'erp_contrato_no_existe'; end if;
  select coalesce(sum(g.monto), 0) into bruto from erp.pagos g join erp.cobros q on q.id = g.cobro_id
  where q.contrato_id = c.id and q.concepto = 'arriendo' and g.estado = 'confirmado' and g.liquidacion_id is null;
  com := round(bruto * c.comision_pct / 100);
  return jsonb_build_object('hoy', erp.hoy(), 'uf', erp.uf(erp.hoy()), 'mio', c.user_id = auth.uid(), 'contrato', to_jsonb(c) - 'user_id',
    'cobros', (select coalesce(jsonb_agg(to_jsonb(q) order by q.vence_el desc), '[]'::jsonb) from erp.cobros_v q where q.contrato_id = c.id),
    'pagos', (select coalesce(jsonb_agg(to_jsonb(g) - 'registrado_por' || jsonb_build_object('del_arrendatario', g.registrado_por is distinct from c.user_id) order by g.creado_en desc), '[]'::jsonb)
              from erp.pagos g join erp.cobros q on q.id = g.cobro_id where q.contrato_id = c.id),
    'liquidaciones', (select coalesce(jsonb_agg(to_jsonb(l) order by l.transferida_el desc, l.creada_en desc), '[]'::jsonb) from erp.liquidaciones l where l.contrato_id = c.id),
    'por_liquidar', jsonb_build_object('cobrado', bruto, 'comision', com, 'iva', case when c.comision_iva then round(com * public.iva_cl()) else 0 end));
end $$;

-- ===== Permisos de ejecución =====
-- Se nombran una por una: solo las funciones de este archivo.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as s from pg_proc p where p.pronamespace = 'erp'::regnamespace loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
  end loop;
  for f in select p.oid::regprocedure as s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('erp_guardar_contrato', 'erp_reajustar', 'erp_agregar_cobro',
      'erp_editar_cobro', 'erp_registrar_pago', 'erp_resolver_pago', 'erp_liquidar', 'erp_anular_liquidacion', 'erp_terminar_contrato', 'erp_informar_pago', 'mis_compromisos', 'erp_menu', 'erp_panel', 'erp_contrato') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    execute format('grant execute on function %s to authenticated', f.s);
  end loop;
end $$;

-- Todos los días a las 11:15 UTC (8:15 en Santiago en verano, 7:15 en invierno).
do $$ begin
  if exists (select 1 from cron.job where jobname = 'erp-diario') then perform cron.unschedule('erp-diario'); end if;
  perform cron.schedule('erp-diario', '15 11 * * *', 'select erp.diario()');
end $$;
