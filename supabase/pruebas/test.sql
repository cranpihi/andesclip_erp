\set ON_ERROR_STOP 1
create function hoycl() returns date language sql as $$ select (now() at time zone 'America/Santiago')::date $$; create schema x; grant usage on schema x to authenticated;
create function x.cv(u uuid) returns setof erp.cobros_v language sql security definer as 'select * from erp.cobros_v where id=u';
create function x.q(t text) returns text language plpgsql security definer as $$ declare r text; begin execute t into r; return r; end $$;
create function soy(n int) returns void language sql as $$ select set_config('app.uid','00000000-0000-0000-0000-00000000000'||n,false) $$;
create function falla(q text, esperado text) returns text language plpgsql as $$ begin execute q; raise exception 'NO_FALLO %', q; exception when others then if sqlerrm like '%'||esperado||'%' and sqlerrm not like 'NO_FALLO%' then return 'ok '||esperado; end if; raise exception 'esperaba % y dio: %', esperado, sqlerrm; end $$;
create function igual(a anyelement, b anyelement, m text) returns text language plpgsql as $$ begin if a is distinct from b then raise exception '%: % <> %', m, a, b; end if; return 'ok '||m; end $$;
create table ctx(k text primary key, v uuid); grant all on ctx to authenticated;
\set base '{"propiedad":"Av. Uno 123, depto 4","comuna":"Ñuñoa","arr_nombre":"Ana Arr","arr_email":"ARR@x.cl","arr_telefono":"9 1234 5678","arr_rut":"12.345.678-5","prop_nombre":"Pedro Prop","prop_email":"prop@x.cl","dia_pago":"5","comision_pct":"10","comision_iva":true,"instrucciones_pago":"Banco X"'
set role authenticated;
select soy(2); select falla($q$select erp_guardar_contrato('{}')$q$,'erp_solo_corredores');
select soy(1);
select falla($q$select erp_guardar_contrato('{"propiedad":"a"}')$q$,'erp_propiedad_invalida');
insert into ctx select 'clp', erp_guardar_contrato((:'base'||',"moneda":"CLP","renta":"500000","inicio":"'||(date_trunc('month',hoycl())-interval '2 month')::date||'","primer_cobro":"'||(date_trunc('month',hoycl())-interval '1 month')::date||'"}')::jsonb);
insert into ctx select 'uf', erp_guardar_contrato((:'base'||',"moneda":"UF","renta":"15.5","inicio":"'||(date_trunc('month',hoycl())-interval '1 month')::date||'"}')::jsonb);
select e->>'periodo',e->>'vence_el',e->>'clp',e->>'estimado',e->>'estado' from jsonb_array_elements(erp_panel()->'cobros') e;
select igual(erp_generar_cobros_x, 1, 'x') from (select 1 erp_generar_cobros_x) t;
select falla($q$select erp.generar_cobros(null)$q$,'permission denied');
select falla($q$insert into erp.contratos(user_id) values (auth.uid())$q$,'permission denied');
insert into ctx select 'c1', x.q(format('select id from erp.cobros where contrato_id=%L order by periodo limit 1',(select v from ctx where k='clp')))::uuid;
insert into ctx select 'u1', x.q(format('select id from erp.cobros where contrato_id=%L order by periodo limit 1',(select v from ctx where k='uf')))::uuid;
-- otro corredor / admin plataforma no ven; jefa ve pero no edita
select soy(4); select igual(jsonb_array_length(erp_panel()->'contratos')::bigint,0::bigint,'otro corredor no ve'); select igual(jsonb_array_length(erp_panel()->'cobros')::bigint,0::bigint,'otro no ve cobros');
select falla(format('select erp_registrar_pago(%L,1000,hoycl(),''efectivo'')',(select v from ctx where k='c1')),'erp_contrato_no_existe');
select soy(7); select igual(jsonb_array_length(erp_panel()->'contratos')::bigint,0::bigint,'admin plataforma no ve');
select soy(5); select igual(jsonb_array_length(erp_panel()->'contratos')::bigint,2::bigint,'jefa ve');
select falla(format('select erp_terminar_contrato(%L,hoycl())',(select v from ctx where k='clp')),'erp_contrato_no_existe');
-- arrendatario
select soy(2); select igual(jsonb_array_length(erp_panel()->'contratos')::bigint,0::bigint,'arr no ve panel');
select igual(jsonb_array_length(mis_compromisos()),2,'arr ve 2'); select igual((mis_compromisos()::text ~ 'comision|prop@x'),false,'arr sin datos internos');
select falla(format('select erp_informar_pago(%L,600000,hoycl(),''transferencia'')',(select v from ctx where k='c1')),'erp_pago_excede');
insert into ctx select 'p1', erp_informar_pago((select v from ctx where k='c1'),500000,hoycl(),'transferencia','ABC');
select falla(format('select erp_informar_pago(%L,1,hoycl(),''transferencia'')',(select v from ctx where k='c1')),'erp_ya_informado');
select falla(format('select erp_resolver_pago(%L,true)',(select v from ctx where k='p1')),'erp_contrato_no_existe');
select soy(6); select igual(jsonb_array_length(mis_compromisos()),0,'sin confirmar no ve');
select soy(3); select igual(mis_compromisos()->0->>'papel','propietario','prop'); select igual((mis_compromisos()::text ~ 'arr@x|instrucciones_pago": "B'),false,'prop sin contacto arr');
select falla(format('select erp_informar_pago(%L,1,hoycl(),''transferencia'')',(select v from ctx where k='c1')),'erp_contrato_no_existe');
-- confirmar, UF, liquidar
select soy(1); select igual((erp_menu()->>'por_confirmar'),'1','menu');
select igual((select estado from x.cv((select v from ctx where k='c1'))),'por_confirmar','estado');
select erp_resolver_pago((select v from ctx where k='p1'),true); select igual((select estado from x.cv((select v from ctx where k='c1'))),'pagado','pagado');
select falla(format('select erp_liquidar(%L,400000,0,null,hoycl())',(select v from ctx where k='clp')),'erp_monto_cambio');
select falla(format('select erp_liquidar(%L,500000,450000,''algo'',hoycl())',(select v from ctx where k='clp')),'erp_descuento_excede');
insert into ctx select 'l1', erp_liquidar((select v from ctx where k='clp'),500000,20000,'Gasfiter',hoycl(),'T1');
select igual(x.q('select neto from erp.liquidaciones')::numeric,420500::numeric,'neto 500000-50000-9500-20000');
select falla(format('select erp_resolver_pago(%L,false)',(select v from ctx where k='p1')),'erp_pago_liquidado');
select falla(format('select erp_liquidar(%L,500000,0,null,hoycl())',(select v from ctx where k='clp')),'erp_nada_que_liquidar');
select erp_anular_liquidacion((select v from ctx where k='l1')); select igual(x.q('select count(*) from erp.pagos where liquidacion_id is null and estado=''confirmado''')::bigint,1::bigint,'liq anulada libera');
insert into ctx select 'p2', erp_registrar_pago((select v from ctx where k='u1'),100000,hoycl(),'transferencia');
select monto, clp, saldo, estado from x.cv((select v from ctx where k='u1'));
select falla(format('select erp_editar_cobro(%L,10)',(select v from ctx where k='u1')),'erp_cobro_con_pagos');
select erp_resolver_pago((select v from ctx where k='p2'),false,'Error'); select igual(x.q('select count(clp_fijo) from erp.cobros where clp_fijo is not null and id='''||(select v from ctx where k='u1')||'''')::numeric,0::numeric,'uf suelta');
select igual(erp_reajustar((select v from ctx where k='clp'),520000,(hoycl()+35)),1,'reajusta solo futuro');
select erp_agregar_cobro((select v from ctx where k='clp'),'gasto_comun','GC',45000,hoycl()+2);
select igual(erp_guardar_contrato((:'base'||',"id":"'||(select v from ctx where k='clp')||'","renta":"1","inicio":"2025-01-01"}')::jsonb),(select v from ctx where k='clp'),'editar'); select igual((erp_contrato((select v from ctx where k='clp'))->'contrato'->>'renta')::numeric,520000::numeric,'renta intacta');
select erp_terminar_contrato((select v from ctx where k='uf'),hoycl()); select falla(format('select erp_reajustar(%L,1,hoycl())',(select v from ctx where k='uf')),'erp_contrato_terminado');
reset role; select igual(erp.generar_cobros(null),0,'no duplica'); select erp.diario(); select erp.diario();
select user_id, titulo, cuerpo from notificaciones order by 1,2;
set role anon; select falla('select mis_compromisos()','permission denied'); select falla('select * from erp.contratos','permission denied'); select falla('select erp_panel()','permission denied');
