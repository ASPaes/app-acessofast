-- ---------------------------------------------------------------------------
-- Metricas de atendimento para o DoctorSaaS, pela chave de integracao.
--
-- O QUE MUDA
-- Ate aqui a chave do DoctorSaaS so escrevia (vincular conversa, carga de
-- clientes). Agora ela tambem LE os numeros de atendimento da empresa: o mesmo
-- resumo, serie diaria, por tecnico e por computador que o painel mostra em
-- Operacao, e a lista de atendimentos linha a linha, para o DoctorSaaS guardar e
-- recortar do jeito dele.
--
-- TRES PECAS
--   1. integration_settings.share_metrics — a empresa liga ou nao. Padrao
--      desligado: a chave foi emitida para abrir acesso remoto da conversa, e
--      quem a gerou nao concordou em mandar a atividade dos tecnicos para fora.
--   2. ops_* passam a aceitar a service_role, SEMPRE com empresa explicita.
--      Antes o escopo saia so do usuario logado; a edge function nao tem
--      usuario, e a resposta vinha zerada. Mesma funcao, mesmo numero do painel —
--      duplicar a conta para a integracao seria convite a divergir.
--   3. integracao_atendimentos — a lista crua, paginada por (inicio, id). So a
--      service_role executa, e so com empresa explicita.
--
-- POR QUE NAO private.is_backend()
-- Ela tambem da verdadeiro para quem chama SEM login (auth.uid() nulo). Aqui a
-- porta e so a service_role, conferida pelo claim do JWT.
--
-- ANTES DE APLICAR
-- As ops_* abaixo sao a versao de 20260819180000_ops_metricas com o escopo novo.
-- Se alguem mudou as funcoes direto no banco depois disso, conferir com
-- pg_get_functiondef antes, para nao desfazer a mudanca sem ver.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. A chave liga/desliga
-- ---------------------------------------------------------------------------
alter table public.integration_settings
  add column if not exists share_metrics boolean not null default false;

comment on column public.integration_settings.share_metrics is
  'Se o parceiro pode ler, com a chave da empresa, as metricas e a lista de atendimentos. '
  'Padrao false: a chave nasceu para abrir acesso remoto, nao para exportar atividade.';

-- ---------------------------------------------------------------------------
-- 2. ops_* com escopo que aceita a service_role
--
-- O escopo novo, igual nas quatro:
--   service_role + p_tenant dado -> aquela empresa
--   service_role + p_tenant nulo -> nada (nunca "a plataforma inteira": um bug
--                                   que esquecesse a empresa nao pode virar
--                                   vazamento de todas)
--   usuario logado               -> exatamente a regra de antes
--
-- E o desempate no ORDER BY, para a edge function paginar com range() sem
-- repetir nem pular linha entre paginas. Nao muda a ordem que o painel ve.
-- ---------------------------------------------------------------------------

create or replace function public.ops_resumo(p_tenant uuid default null, p_dias int default 30)
returns table (
  acessos                bigint,
  em_andamento           bigint,
  horas                  numeric,
  duracao_media_s        numeric,
  duracao_mediana_s      numeric,
  duracao_p90_s          numeric,
  tecnicos               bigint,
  dispositivos_acessados bigint,
  dispositivos_novos     bigint,
  dispositivos_ativos    bigint,
  clientes_atendidos     bigint,
  fora_horario           bigint,
  pico_simultaneo        bigint,
  limite_plano           int,
  reacessos_24h          bigint,
  acessos_anterior       bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with quem as (
    select coalesce(auth.jwt() ->> 'role', '') = 'service_role' as backend
  ),
  escopo as (
    select
      case when private.is_super_admin() or q.backend then p_tenant
           else private.current_tenant_id() end                         as tid,
      (private.is_super_admin() and p_tenant is null)                    as todos,
      case when q.backend then p_tenant is not null
           else private.is_super_admin() or p_tenant is null
                or p_tenant = private.current_tenant_id() end            as ok
      from quem q
  ),
  janela as (
    select (now() at time zone 'America/Sao_Paulo')::date - (greatest(p_dias, 1) - 1) as ini_d,
           greatest(p_dias, 1) as n
  ),
  lim as (
    select date_trunc('day', j.ini_d::timestamp) at time zone 'America/Sao_Paulo' as ini,
           (date_trunc('day', j.ini_d::timestamp) at time zone 'America/Sao_Paulo')
             - (j.n || ' days')::interval                                          as ini_ant
      from janela j
  ),
  base as (
    select cl.*
      from public.connection_logs cl
     cross join escopo e
     where e.ok
       and (e.todos or cl.tenant_id = e.tid)
  ),
  periodo as (
    select b.* from base b cross join lim l where b.session_start >= l.ini
  ),
  anterior as (
    select b.* from base b cross join lim l
     where b.session_start >= l.ini_ant and b.session_start < l.ini
  ),
  eventos as (
    select p.session_start as t, 1 as d from periodo p
    union all
    select coalesce(p.session_end, now()) as t, -1 as d from periodo p
  ),
  pico as (
    select coalesce(max(soma), 0) as v
      from (select sum(d) over (order by t, d desc) as soma from eventos) x
  ),
  reacesso as (
    select count(*) as v from (
      select p.session_start,
             lag(p.session_start) over (partition by p.rustdesk_id order by p.session_start) as ant
        from periodo p
    ) x
     where x.ant is not null and x.session_start - x.ant <= interval '24 hours'
  ),
  novos as (
    select count(*) as v from (
      select b.address_book_id, min(b.session_start) as primeira
        from base b
       where b.address_book_id is not null
       group by b.address_book_id
    ) x cross join lim l
     where x.primeira >= l.ini
  ),
  ativos as (
    select count(*) as v
      from public.address_book ab cross join escopo e
     where e.ok and (e.todos or ab.tenant_id = e.tid)
       and ab.is_active
       and ab.last_online > now() - interval '5 minutes'
  ),
  plano as (
    select min(coalesce(t.max_concurrent_per_tech, pl.max_concurrent_per_tech)) as v
      from public.tenants t
      left join public.plans pl on pl.code = t.plan_code
     cross join escopo e
     where e.ok and not e.todos and t.id = e.tid
  )
  select
    count(*),
    count(*) filter (where p.status = 'active'),
    round(coalesce(sum(p.duration_seconds), 0) / 3600.0, 1),
    round(avg(p.duration_seconds)::numeric, 0),
    round(percentile_cont(0.5) within group (order by p.duration_seconds)::numeric, 0),
    round(percentile_cont(0.9) within group (order by p.duration_seconds)::numeric, 0),
    count(distinct p.technician_id),
    count(distinct p.address_book_id),
    (select v from novos),
    (select v from ativos),
    count(distinct ab.client_id),
    count(*) filter (
      where extract(hour  from p.session_start at time zone 'America/Sao_Paulo') < 8
         or extract(hour  from p.session_start at time zone 'America/Sao_Paulo') >= 18
         or extract(isodow from p.session_start at time zone 'America/Sao_Paulo') >= 6
    ),
    (select v from pico),
    (select v from plano),
    (select v from reacesso),
    (select count(*) from anterior)
  from periodo p
  left join public.address_book ab on ab.id = p.address_book_id;
$$;

create or replace function public.ops_por_tecnico(p_tenant uuid default null, p_dias int default 30)
returns table (
  tecnico         text,
  acessos         bigint,
  horas           numeric,
  duracao_media_s numeric,
  dispositivos    bigint,
  clientes        bigint,
  fora_horario    bigint,
  ultimo          timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with quem as (
    select coalesce(auth.jwt() ->> 'role', '') = 'service_role' as backend
  ),
  escopo as (
    select
      case when private.is_super_admin() or q.backend then p_tenant
           else private.current_tenant_id() end                         as tid,
      (private.is_super_admin() and p_tenant is null)                    as todos,
      case when q.backend then p_tenant is not null
           else private.is_super_admin() or p_tenant is null
                or p_tenant = private.current_tenant_id() end            as ok
      from quem q
  ),
  lim as (
    select date_trunc('day',
             ((now() at time zone 'America/Sao_Paulo')::date - (greatest(p_dias,1) - 1))::timestamp
           ) at time zone 'America/Sao_Paulo' as ini
  )
  select
    coalesce(pr.full_name, cl.technician_email, 'Fora do painel'),
    count(*),
    round(coalesce(sum(cl.duration_seconds), 0) / 3600.0, 1),
    round(avg(cl.duration_seconds)::numeric, 0),
    count(distinct cl.address_book_id),
    count(distinct ab.client_id),
    count(*) filter (
      where extract(hour  from cl.session_start at time zone 'America/Sao_Paulo') < 8
         or extract(hour  from cl.session_start at time zone 'America/Sao_Paulo') >= 18
         or extract(isodow from cl.session_start at time zone 'America/Sao_Paulo') >= 6
    ),
    max(cl.session_start)
  from public.connection_logs cl
  cross join escopo e
  cross join lim l
  left join public.profiles pr    on pr.id = cl.technician_id
  left join public.address_book ab on ab.id = cl.address_book_id
  where e.ok
    and (e.todos or cl.tenant_id = e.tid)
    and cl.session_start >= l.ini
  group by 1
  order by count(*) desc, 1;
$$;

create or replace function public.ops_por_dispositivo(p_tenant uuid default null, p_dias int default 30)
returns table (
  dispositivo text,
  rustdesk_id text,
  cliente     text,
  acessos     bigint,
  horas       numeric,
  tecnicos    bigint,
  reacessos   bigint,
  ultimo      timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with quem as (
    select coalesce(auth.jwt() ->> 'role', '') = 'service_role' as backend
  ),
  escopo as (
    select
      case when private.is_super_admin() or q.backend then p_tenant
           else private.current_tenant_id() end                         as tid,
      (private.is_super_admin() and p_tenant is null)                    as todos,
      case when q.backend then p_tenant is not null
           else private.is_super_admin() or p_tenant is null
                or p_tenant = private.current_tenant_id() end            as ok
      from quem q
  ),
  lim as (
    select date_trunc('day',
             ((now() at time zone 'America/Sao_Paulo')::date - (greatest(p_dias,1) - 1))::timestamp
           ) at time zone 'America/Sao_Paulo' as ini
  ),
  periodo as (
    select cl.*
      from public.connection_logs cl
     cross join escopo e
     cross join lim l
     where e.ok and (e.todos or cl.tenant_id = e.tid) and cl.session_start >= l.ini
  ),
  com_gap as (
    select p.*,
           p.session_start
             - lag(p.session_start) over (partition by p.rustdesk_id order by p.session_start) as gap
      from periodo p
  )
  select
    coalesce(ab.alias, g.rustdesk_id),
    g.rustdesk_id,
    c.name,
    count(*),
    round(coalesce(sum(g.duration_seconds), 0) / 3600.0, 1),
    count(distinct g.technician_id),
    count(*) filter (where g.gap is not null and g.gap <= interval '24 hours'),
    max(g.session_start)
  from com_gap g
  left join public.address_book ab on ab.id = g.address_book_id
  left join public.clients c       on c.id = ab.client_id
  group by g.rustdesk_id, ab.alias, c.name
  order by count(*) desc, g.rustdesk_id, ab.alias nulls first, c.name nulls first;
$$;

create or replace function public.ops_por_dia(p_tenant uuid default null, p_dias int default 30)
returns table (
  dia          date,
  acessos      bigint,
  horas        numeric,
  tecnicos     bigint,
  dispositivos bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with quem as (
    select coalesce(auth.jwt() ->> 'role', '') = 'service_role' as backend
  ),
  escopo as (
    select
      case when private.is_super_admin() or q.backend then p_tenant
           else private.current_tenant_id() end                         as tid,
      (private.is_super_admin() and p_tenant is null)                    as todos,
      case when q.backend then p_tenant is not null
           else private.is_super_admin() or p_tenant is null
                or p_tenant = private.current_tenant_id() end            as ok
      from quem q
  ),
  dias as (
    select generate_series(
             (now() at time zone 'America/Sao_Paulo')::date - (greatest(p_dias,1) - 1),
             (now() at time zone 'America/Sao_Paulo')::date,
             interval '1 day')::date as dia
  ),
  agg as (
    select (cl.session_start at time zone 'America/Sao_Paulo')::date as dia,
           count(*) as acessos,
           round(coalesce(sum(cl.duration_seconds), 0) / 3600.0, 1) as horas,
           count(distinct cl.technician_id) as tecnicos,
           count(distinct cl.address_book_id) as dispositivos
      from public.connection_logs cl
     cross join escopo e
     where e.ok and (e.todos or cl.tenant_id = e.tid)
     group by 1
  )
  select d.dia,
         coalesce(a.acessos, 0),
         coalesce(a.horas, 0),
         coalesce(a.tecnicos, 0),
         coalesce(a.dispositivos, 0)
    from dias d
    left join agg a on a.dia = d.dia
   where (select ok from escopo)
   order by d.dia desc;
$$;

-- service_role nominal: o default privilege do Supabase costuma conceder, mas a
-- integracao para de funcionar em silencio (resposta zerada nao, erro 42501) se
-- um dia nao conceder. Melhor dizer aqui.
grant execute on function public.ops_resumo(uuid, int)          to service_role;
grant execute on function public.ops_por_tecnico(uuid, int)     to service_role;
grant execute on function public.ops_por_dispositivo(uuid, int) to service_role;
grant execute on function public.ops_por_dia(uuid, int)         to service_role;

-- ---------------------------------------------------------------------------
-- 3. A lista crua
--
-- Paginacao por chave (inicio, id), nunca por OFFSET: atendimento novo entrando
-- no meio da leitura empurraria as paginas e o parceiro perderia linha.
--
-- O que fica de fora, de proposito: o IP do tecnico (dado pessoal que nao serve
-- a metrica nenhuma) e as notas livres. Delas so saem os dois sinais que o
-- painel ja le — origem (painel ou acesso externo) e barrado pelo horario.
-- ---------------------------------------------------------------------------
create or replace function public.integracao_atendimentos(
  p_tenant      uuid,
  p_de          timestamptz,
  p_ate         timestamptz default null,
  p_apos_inicio timestamptz default null,
  p_apos_id     uuid        default null,
  p_limite      int         default 200
)
returns table (
  id                     uuid,
  inicio                 timestamptz,
  fim                    timestamptz,
  duracao_s              integer,
  status                 text,
  ultimo_sinal           timestamptz,
  origem                 text,
  fora_horario_comercial boolean,
  barrado_horario_acesso boolean,
  tecnico_id             uuid,
  tecnico_nome           text,
  tecnico_email          text,
  dispositivo_id         uuid,
  rustdesk_id            text,
  dispositivo_apelido    text,
  cliente_id             uuid,
  cliente_nome           text,
  cliente_documento      text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    cl.id,
    cl.session_start,
    cl.session_end,
    cl.duration_seconds::integer,
    cl.status::text,
    cl.last_heartbeat_at,
    -- Mesmo marcador que a Auditoria le (MARCA_EXTERNO), por prefixo.
    case when coalesce(cl.notes, '') like 'Acesso externo%' then 'externo' else 'painel' end,
    -- Mesma regra das ops_*: antes das 8h, das 18h em diante ou fim de semana.
    (   extract(hour  from cl.session_start at time zone 'America/Sao_Paulo') < 8
     or extract(hour  from cl.session_start at time zone 'America/Sao_Paulo') >= 18
     or extract(isodow from cl.session_start at time zone 'America/Sao_Paulo') >= 6),
    coalesce(cl.notes, '') like '%fora do horario de acesso%',
    cl.technician_id,
    pr.full_name::text,
    cl.technician_email::text,
    cl.address_book_id,
    cl.rustdesk_id::text,
    ab.alias::text,
    c.id,
    c.name::text,
    c.document::text
  from public.connection_logs cl
  left join public.profiles     pr on pr.id = cl.technician_id
  left join public.address_book ab on ab.id = cl.address_book_id
  left join public.clients      c  on c.id  = ab.client_id
  where coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    and p_tenant is not null
    and cl.tenant_id = p_tenant
    and cl.session_start >= p_de
    and (p_ate is null or cl.session_start < p_ate)
    and (p_apos_inicio is null or (cl.session_start, cl.id) > (p_apos_inicio, p_apos_id))
  order by cl.session_start, cl.id
  limit least(greatest(coalesce(p_limite, 200), 1), 500);
$$;

comment on function public.integracao_atendimentos(uuid, timestamptz, timestamptz, timestamptz, uuid, int) is
  'Atendimentos de UMA empresa para a API de integracao, paginados por (inicio, id). '
  'So service_role, so com empresa explicita. Sem IP do tecnico e sem notas livres.';

revoke all on function public.integracao_atendimentos(uuid, timestamptz, timestamptz, timestamptz, uuid, int)
  from public, anon, authenticated;
grant execute on function public.integracao_atendimentos(uuid, timestamptz, timestamptz, timestamptz, uuid, int)
  to service_role;
