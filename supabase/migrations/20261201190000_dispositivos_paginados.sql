-- Paginação e busca NO BANCO para a tela de Dispositivos e para a escolha de cliente.
--
-- Por quê (01/12/2026): a tela baixava a lista inteira e filtrava no navegador. A API
-- corta em 1000 linhas sem avisar, e um .limit(500) já tinha escondido 20 computadores
-- do super_admin; a Delvale (1.189 clientes) não via os de "S" a "Z". O conserto
-- imediato (buscar em páginas até acabar) resolveu o corte, mas a tela continuava
-- baixando tudo a cada recarga. Com estas funções ela recebe só a página que mostra
-- (50 linhas), e os números do topo vêm contados aqui.
--
-- Segurança: todas são SECURITY INVOKER e leem da v_dispositivo_status (que já é
-- security_invoker) ou de clients — a RLS vale igual à de hoje: super_admin vê
-- todas as empresas, o resto só a própria. Nenhuma recebe "de qual empresa eu sou":
-- p_empresa só ESTREITA o que a RLS já deixou ver.
--
-- Índices: nenhum de propósito. São ~520 computadores e ~2 mil clientes; a busca
-- inteira roda em poucos milissegundos sem índice (medido na aplicação desta
-- migration). Um índice trigram em address_book também pesaria nos ~250 mil
-- UPDATEs/dia de presença, que hoje são quase todos HOT. Rever acima de ~50 mil linhas.

-- A mesma normalização do normalizarTexto do painel (src/lib/clientes.ts): sem
-- acento, minúscula, só letra e dígito. "14.632.051/0001-40" vira "14632051000140" e
-- "João" vira "joao", então a pontuação e o acento deixam de importar na busca.
create or replace function private.normalizar_busca(p text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select regexp_replace(
    translate(lower(coalesce(p, '')),
      'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ',
      'aaaaaaeeeeiiiiooooouuuucnyy'),
    '[^a-z0-9]', '', 'g')
$$;

-- Os filtros da tela, num lugar só (lista e visão agrupada usam os mesmos).
--
-- Busca: o texto normalizado procura em apelido, grupo e nome do cliente. Os DÍGITOS
-- procuram no ID e no documento do cliente, mas só quando o termo não tem letra: a
-- tela antiga casava "PC 2" com todo ID que tivesse um 2, ou seja, com quase tudo.
-- ID copiado da tela ("307 871 329") e CNPJ com pontuação continuam achando.
create or replace function private.dispositivos_filtrados(
  p_busca text,
  p_empresa uuid,
  p_inativos boolean,
  p_so_favoritos boolean,
  p_so_desconhecidos boolean,
  p_marcadores uuid[]
)
returns setof public.v_dispositivo_status
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with termo as (
    select private.normalizar_busca(p_busca) as t,
           case when coalesce(p_busca, '') ~ '[[:alpha:]]' then ''
                else regexp_replace(coalesce(p_busca, ''), '\D', '', 'g') end as dig
  )
  select v.*
  from public.v_dispositivo_status v, termo
  where (coalesce(p_inativos, false) or v.is_active is not false)
    and (p_empresa is null or v.tenant_id = p_empresa)
    and (not coalesce(p_so_favoritos, false) or exists (
          select 1 from public.device_favorites f
          where f.device_id = v.id and f.user_id = auth.uid()))
    and (not coalesce(p_so_desconhecidos, false) or v.agent_version is null)
    and (coalesce(cardinality(p_marcadores), 0) = 0 or exists (
          select 1 from public.device_marker_assignments a
          where a.device_id = v.id and a.marker_id = any (p_marcadores)))
    and (termo.t = ''
         or strpos(private.normalizar_busca(v.alias), termo.t) > 0
         or strpos(private.normalizar_busca(v.device_group), termo.t) > 0
         or strpos(private.normalizar_busca(v.cliente_nome), termo.t) > 0
         or (termo.dig <> '' and (strpos(v.rustdesk_id, termo.dig) > 0
                                  or strpos(coalesce(v.cliente_documento, ''), termo.dig) > 0)))
$$;

-- Uma página da lista (mais novos primeiro, como a tela sempre mostrou) e o total
-- que casa com os filtros. p_grupo abre um grupo da visão agrupada: a chave é o
-- device_group sem espaço nas pontas, ou '__sem_grupo__'.
create or replace function public.listar_dispositivos(
  p_busca text default null,
  p_empresa uuid default null,
  p_inativos boolean default false,
  p_so_favoritos boolean default false,
  p_so_desconhecidos boolean default false,
  p_marcadores uuid[] default null,
  p_grupo text default null,
  p_limite integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  rustdesk_id text,
  alias text,
  device_group text,
  os text,
  last_online timestamptz,
  agent_version text,
  created_at timestamptz,
  tenant_id uuid,
  is_active boolean,
  ignorar_presenca boolean,
  privado boolean,
  observacoes text,
  client_id uuid,
  cliente_nome text,
  cliente_documento text,
  cliente_documento_tipo text,
  cliente_telefone text,
  empresa_nome text,
  status_presenca text,
  total bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select d.id, d.rustdesk_id, d.alias, d.device_group, d.os, d.last_online, d.agent_version,
         d.created_at, d.tenant_id, d.is_active, d.ignorar_presenca, d.privado, d.observacoes,
         d.client_id, d.cliente_nome, d.cliente_documento, d.cliente_documento_tipo::text,
         d.cliente_telefone, d.empresa_nome, d.status_presenca,
         count(*) over () as total
  from private.dispositivos_filtrados(p_busca, p_empresa, p_inativos, p_so_favoritos,
                                      p_so_desconhecidos, p_marcadores) d
  where p_grupo is null
     or coalesce(nullif(btrim(d.device_group), ''), '__sem_grupo__') = p_grupo
  order by d.created_at desc, d.id
  limit least(greatest(coalesce(p_limite, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Visão agrupada: uma linha por grupo (device_group), com os mesmos contadores que a
-- tela montava no navegador, também paginada. Ordem alfabética em pt-BR, "Sem grupo"
-- por último. O documento é o do computador mais novo do grupo que tem um.
create or replace function public.grupos_dispositivos(
  p_busca text default null,
  p_empresa uuid default null,
  p_inativos boolean default false,
  p_so_favoritos boolean default false,
  p_so_desconhecidos boolean default false,
  p_marcadores uuid[] default null,
  p_limite integer default 50,
  p_offset integer default 0
)
returns table (
  chave text,
  rotulo text,
  dispositivos bigint,
  online bigint,
  atendimento bigint,
  offline bigint,
  sem_status bigint,
  ultimo timestamptz,
  documento text,
  documento_tipo text,
  total bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with g as (
    select coalesce(nullif(btrim(d.device_group), ''), '__sem_grupo__') as chave,
           coalesce(nullif(btrim(d.device_group), ''), 'Sem grupo') as rotulo,
           count(*) as dispositivos,
           count(*) filter (where d.status_presenca = 'online') as online,
           count(*) filter (where d.status_presenca = 'atendimento') as atendimento,
           count(*) filter (where d.status_presenca = 'offline') as offline,
           count(*) filter (where d.status_presenca = 'sem_status') as sem_status,
           max(d.last_online) as ultimo,
           (array_agg(d.cliente_documento order by d.created_at desc, d.id)
              filter (where d.cliente_documento is not null))[1] as documento,
           (array_agg(d.cliente_documento_tipo::text order by d.created_at desc, d.id)
              filter (where d.cliente_documento is not null))[1] as documento_tipo
    from private.dispositivos_filtrados(p_busca, p_empresa, p_inativos, p_so_favoritos,
                                        p_so_desconhecidos, p_marcadores) d
    group by 1, 2
  )
  select g.chave, g.rotulo, g.dispositivos, g.online, g.atendimento, g.offline, g.sem_status,
         g.ultimo, g.documento, g.documento_tipo, count(*) over () as total
  from g
  order by (g.chave = '__sem_grupo__'), g.rotulo collate "pt-BR-x-icu", g.chave
  limit least(greatest(coalesce(p_limite, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Os números do topo da tela e a referência de versão "em dia" da coluna Agente.
--
-- Contadores: no escopo do filtro de empresa (p_empresa), como a tela fazia.
-- 'cadastrados' e as versões olham tudo o que a pessoa vê, sem o filtro de empresa,
-- também como antes: a versão mais nova da frota é a régua de "desatualizado", e o
-- vazio "nenhum cadastrado" só aparece para quem não tem computador nenhum.
-- 'desconhecidos' pula quem foi cadastrado há menos de 15 min (ainda instalando: é a
-- JANELA_INSTALACAO_MS da tela).
create or replace function public.resumo_dispositivos(p_empresa uuid default null)
returns json
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select json_build_object(
    'cadastrados', count(*),
    'online', count(*) filter (where (p_empresa is null or tenant_id = p_empresa)
                                 and status_presenca = 'online'),
    'atendimento', count(*) filter (where (p_empresa is null or tenant_id = p_empresa)
                                      and status_presenca = 'atendimento'),
    'offline', count(*) filter (where (p_empresa is null or tenant_id = p_empresa)
                                  and status_presenca = 'offline'),
    'sem_status', count(*) filter (where (p_empresa is null or tenant_id = p_empresa)
                                     and status_presenca = 'sem_status'),
    'desconhecidos', count(*) filter (where (p_empresa is null or tenant_id = p_empresa)
                                        and is_active is not false
                                        and agent_version is null
                                        and created_at <= now() - interval '15 minutes'),
    'versao_windows', max(left(agent_version, 10)) filter (
                        where agent_version ~ '^\d{4}\.\d{2}\.\d{2}'
                          and coalesce(os, '') !~* 'android'),
    'versao_android', max(left(agent_version, 10)) filter (
                        where agent_version ~ '^\d{4}\.\d{2}\.\d{2}'
                          and os ~* 'android')
  )
  from public.v_dispositivo_status
$$;

-- Escolha de cliente (Adicionar/Editar dispositivo e o /conectar): os primeiros
-- p_limite clientes que casam com a busca, em ordem de nome, e o total. Mesma busca
-- dos computadores: nome sem acento e sem pontuação; dígitos no documento.
-- p_empresa nulo = todas as empresas que a RLS deixa ver (o /conectar não filtra).
create or replace function public.buscar_clientes(
  p_empresa uuid default null,
  p_busca text default null,
  p_so_ativos boolean default false,
  p_limite integer default 20
)
returns table (
  id uuid,
  name text,
  document text,
  document_type text,
  tenant_id uuid,
  total bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with termo as (
    select private.normalizar_busca(p_busca) as t,
           case when coalesce(p_busca, '') ~ '[[:alpha:]]' then ''
                else regexp_replace(coalesce(p_busca, ''), '\D', '', 'g') end as dig
  )
  select c.id, c.name, c.document, c.document_type::text, c.tenant_id,
         count(*) over () as total
  from public.clients c, termo
  where (p_empresa is null or c.tenant_id = p_empresa)
    and (not coalesce(p_so_ativos, false) or c.is_active)
    and (termo.t = ''
         or strpos(private.normalizar_busca(c.name), termo.t) > 0
         or (termo.dig <> '' and strpos(coalesce(c.document, ''), termo.dig) > 0))
  order by c.name, c.id
  limit least(greatest(coalesce(p_limite, 20), 1), 100)
$$;

revoke all on function private.normalizar_busca(text) from public, anon;
revoke all on function private.dispositivos_filtrados(text, uuid, boolean, boolean, boolean, uuid[]) from public, anon;
revoke all on function public.listar_dispositivos(text, uuid, boolean, boolean, boolean, uuid[], text, integer, integer) from public, anon;
revoke all on function public.grupos_dispositivos(text, uuid, boolean, boolean, boolean, uuid[], integer, integer) from public, anon;
revoke all on function public.resumo_dispositivos(uuid) from public, anon;
revoke all on function public.buscar_clientes(uuid, text, boolean, integer) from public, anon;

grant execute on function private.normalizar_busca(text) to authenticated;
grant execute on function private.dispositivos_filtrados(text, uuid, boolean, boolean, boolean, uuid[]) to authenticated;
grant execute on function public.listar_dispositivos(text, uuid, boolean, boolean, boolean, uuid[], text, integer, integer) to authenticated;
grant execute on function public.grupos_dispositivos(text, uuid, boolean, boolean, boolean, uuid[], integer, integer) to authenticated;
grant execute on function public.resumo_dispositivos(uuid) to authenticated;
grant execute on function public.buscar_clientes(uuid, text, boolean, integer) to authenticated;
