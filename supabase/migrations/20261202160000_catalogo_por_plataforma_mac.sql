-- Mac no auto-update (02/12/2026): o catalogo passa a ter UMA LINHA POR PLATAFORMA com a MESMA
-- versao. O agente e o app do Mac saem do mesmo commit do Windows, com o mesmo rotulo; uma
-- liberacao na tela Atualizacoes vale para os dois, e cada maquina so recebe a linha do seu
-- sistema (os resolve_*). Sem a linha do Mac para a versao liberada, os Macs ficam onde estao.
--
-- Nada muda para o Windows: o alvo global continua exigindo a linha do Windows no catalogo (a
-- chave estrangeira passa a ser (versao, 'windows')), e os resolve_* do Windows sao os mesmos.

alter table public.agent_update_policy drop constraint agent_update_policy_target_version_fkey;
alter table public.client_update_policy drop constraint client_update_policy_target_version_fkey;

alter table public.agent_releases drop constraint agent_releases_pkey;
alter table public.agent_releases add constraint agent_releases_pkey primary key (version, platform);
alter table public.client_releases drop constraint client_releases_pkey;
alter table public.client_releases add constraint client_releases_pkey primary key (version, platform);

-- A mesma garantia de antes: o alvo global so aponta para versao que tem a linha do Windows.
alter table public.agent_update_policy
  add column target_platform text generated always as ('windows') stored;
alter table public.agent_update_policy
  add constraint agent_update_policy_target_fkey foreign key (target_version, target_platform)
  references public.agent_releases (version, platform);
alter table public.client_update_policy
  add column target_platform text generated always as ('windows') stored;
alter table public.client_update_policy
  add constraint client_update_policy_target_fkey foreign key (target_version, target_platform)
  references public.client_releases (version, platform);

-- App: o Mac recebe a linha 'darwin' (antes so existia o ramo do Windows).
create or replace function public.resolve_client_update(p_device_id uuid, p_current_version text)
 returns table(version text, url text, sha256 text, signature text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with alvo as (
    select
      coalesce(ab.client_target_version,
               ts.client_target_version,
               pol.target_version) as version,
      case
        when ab.os ilike 'windows%' then 'windows'
        when ab.os ilike 'macos%'   then 'darwin'
      end                          as platform
      from public.address_book ab
      left join public.tenant_settings ts on ts.tenant_id = ab.tenant_id
      cross join public.client_update_policy pol
     where ab.id = p_device_id
  )
  select r.version, r.url, r.sha256, r.signature
    from public.client_releases r
    join alvo a
      on r.version  = a.version
     and r.platform = a.platform
   where a.platform is not null
     and r.version is distinct from coalesce(p_current_version, '');
$function$;

-- Liberar para todos: a versao precisa ter a linha do Windows (o que a chave estrangeira exige).
create or replace function public.liberar_versao(p_produto text, p_versao text, p_soltar_fixadas boolean default true)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_anterior text;
  v_soltas   integer := 0;
  v_empresas integer := 0;
begin
  if not private.super_admin_ativo() then
    raise exception 'Somente a equipe AcessoFast (super_admin) libera versão' using errcode = '42501';
  end if;

  if p_produto = 'agente' then
    if not exists (select 1 from public.agent_releases r where r.version = p_versao and r.platform = 'windows') then
      raise exception 'Versão % do agente não está no catálogo', p_versao using errcode = '22023';
    end if;
    select pol.target_version into v_anterior from public.agent_update_policy pol where pol.id;
    update public.agent_update_policy set target_version = p_versao, updated_at = now() where id;
    if p_soltar_fixadas then
      update public.address_book set agent_target_version = null where agent_target_version is not null;
      get diagnostics v_soltas = row_count;
      update public.tenant_settings set agent_target_version = null where agent_target_version is not null;
      get diagnostics v_empresas = row_count;
    end if;

  elsif p_produto = 'app' then
    if not exists (select 1 from public.client_releases r where r.version = p_versao and r.platform = 'windows') then
      raise exception 'Versão % do app não está no catálogo', p_versao using errcode = '22023';
    end if;
    select pol.target_version into v_anterior from public.client_update_policy pol where pol.id;
    update public.client_update_policy set target_version = p_versao, updated_at = now() where id;
    if p_soltar_fixadas then
      update public.address_book set client_target_version = null where client_target_version is not null;
      get diagnostics v_soltas = row_count;
      update public.tenant_settings set client_target_version = null where client_target_version is not null;
      get diagnostics v_empresas = row_count;
    end if;

  else
    raise exception 'Produto inválido: %', p_produto using errcode = '22023';
  end if;

  insert into public.liberacoes_versao (produto, versao, anterior, alcance, liberado_por)
  values (p_produto, p_versao, v_anterior, 'todas', (select auth.uid()));

  return jsonb_build_object('anterior', v_anterior, 'versao', p_versao,
                            'computadores_soltos', v_soltas, 'empresas_soltas', v_empresas);
end;
$function$;

-- Testar num computador: a versao precisa existir para o SISTEMA dele (um Mac testa a linha do Mac).
create or replace function public.testar_versao(p_produto text, p_versao text, p_device_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_anterior   text;
  v_nome       text;
  v_plataforma text;
begin
  if not private.super_admin_ativo() then
    raise exception 'Somente a equipe AcessoFast (super_admin) testa versão' using errcode = '42501';
  end if;

  select coalesce(ab.alias, ab.rustdesk_id),
         case when p_produto = 'agente' then ab.agent_target_version else ab.client_target_version end,
         case when ab.os ilike 'macos%' then 'darwin'
              when ab.os ilike 'android%' then 'android'
              else 'windows' end
    into v_nome, v_anterior, v_plataforma
    from public.address_book ab where ab.id = p_device_id;
  if not found then
    raise exception 'Computador não encontrado' using errcode = '22023';
  end if;

  if p_produto = 'agente' then
    if p_versao is not null
       and not exists (select 1 from public.agent_releases r where r.version = p_versao and r.platform = v_plataforma) then
      raise exception 'Versão % do agente não está no catálogo para este sistema', p_versao using errcode = '22023';
    end if;
    update public.address_book set agent_target_version = p_versao where id = p_device_id;
  elsif p_produto = 'app' then
    if p_versao is not null
       and not exists (select 1 from public.client_releases r where r.version = p_versao and r.platform = v_plataforma) then
      raise exception 'Versão % do app não está no catálogo para este sistema', p_versao using errcode = '22023';
    end if;
    update public.address_book set client_target_version = p_versao where id = p_device_id;
  else
    raise exception 'Produto inválido: %', p_produto using errcode = '22023';
  end if;

  insert into public.liberacoes_versao (produto, versao, anterior, alcance, device_id, liberado_por)
  values (p_produto, p_versao, v_anterior, 'computador', p_device_id, (select auth.uid()));

  return jsonb_build_object('computador', v_nome, 'anterior', v_anterior, 'versao', p_versao);
end;
$function$;

-- Tela Atualizacoes: as versoes listadas sao as do Windows (uma por rotulo, sem repetir), cada uma
-- dizendo se ja tem a do Mac ('mac': true).
create or replace function public.atualizacoes_resumo()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  r jsonb;
begin
  if not private.super_admin_ativo() then
    raise exception 'Somente a equipe AcessoFast (super_admin) vê as atualizações' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'agente', jsonb_build_object(
      'alvo', (select pol.target_version from public.agent_update_policy pol where pol.id),
      'versoes', coalesce((
        select jsonb_agg(jsonb_build_object('versao', v.version, 'criada_em', v.created_at,
                                            'mac', exists (select 1 from public.agent_releases d
                                                            where d.version = v.version and d.platform = 'darwin'))
                         order by v.created_at desc)
          from (select version, created_at from public.agent_releases
                 where platform = 'windows' order by created_at desc limit 15) v), '[]'::jsonb),
      'frota', coalesce((
        select jsonb_agg(jsonb_build_object('versao', f.versao, 'maquinas', f.n) order by f.n desc)
          from (select ab.agent_version as versao, count(*) as n
                  from public.address_book ab
                 where ab.is_active and ab.last_online > now() - interval '7 days'
                 group by ab.agent_version) f), '[]'::jsonb),
      'fixadas', coalesce((
        select jsonb_agg(jsonb_build_object('id', ab.id, 'nome', coalesce(ab.alias, ab.rustdesk_id),
                                            'fixada', ab.agent_target_version, 'atual', ab.agent_version)
                         order by ab.alias)
          from public.address_book ab where ab.agent_target_version is not null), '[]'::jsonb),
      'empresas_fixadas', (select count(*) from public.tenant_settings ts where ts.agent_target_version is not null)
    ),
    'app', jsonb_build_object(
      'alvo', (select pol.target_version from public.client_update_policy pol where pol.id),
      'versoes', coalesce((
        select jsonb_agg(jsonb_build_object('versao', v.version, 'criada_em', v.created_at,
                                            'mac', exists (select 1 from public.client_releases d
                                                            where d.version = v.version and d.platform = 'darwin'))
                         order by v.created_at desc)
          from (select version, created_at from public.client_releases
                 where platform = 'windows' order by created_at desc limit 15) v), '[]'::jsonb),
      'frota', coalesce((
        select jsonb_agg(jsonb_build_object('versao', f.versao, 'maquinas', f.n) order by f.n desc)
          from (select ab.client_version as versao, count(*) as n
                  from public.address_book ab
                 where ab.is_active and ab.last_online > now() - interval '7 days'
                 group by ab.client_version) f), '[]'::jsonb),
      'fixadas', coalesce((
        select jsonb_agg(jsonb_build_object('id', ab.id, 'nome', coalesce(ab.alias, ab.rustdesk_id),
                                            'fixada', ab.client_target_version, 'atual', ab.client_version)
                         order by ab.alias)
          from public.address_book ab where ab.client_target_version is not null), '[]'::jsonb),
      'empresas_fixadas', (select count(*) from public.tenant_settings ts where ts.client_target_version is not null)
    ),
    'historico', coalesce((
      select jsonb_agg(jsonb_build_object(
               'produto', h.produto, 'versao', h.versao, 'anterior', h.anterior, 'alcance', h.alcance,
               'computador', h.computador, 'por', h.por, 'em', h.liberado_em) order by h.liberado_em desc)
        from (select l.produto, l.versao, l.anterior, l.alcance, l.liberado_em,
                     coalesce(ab.alias, ab.rustdesk_id) as computador,
                     coalesce(p.full_name, p.email) as por
                from public.liberacoes_versao l
                left join public.address_book ab on ab.id = l.device_id
                left join public.profiles p on p.id = l.liberado_por
               order by l.liberado_em desc limit 10) h), '[]'::jsonb)
  ) into r;

  return r;
end;
$function$;
