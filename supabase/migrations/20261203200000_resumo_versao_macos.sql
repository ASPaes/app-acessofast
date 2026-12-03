-- Régua de versão do agente separada para o Mac (03/12/2026).
--
-- A coluna Agente de /dispositivos pinta de laranja quem está atrás da versão mais nova da
-- SUA plataforma. Até aqui só o Android tinha balde próprio: o primeiro Mac (agente
-- 2026.12.02) entrou no balde do Windows e fez todo Windows na versão-alvo (2026.11.24)
-- parecer desatualizado. Agora o Mac tem a sua régua (versao_macos) e fica fora da do
-- Windows. O teste "macos%" é o mesmo dos resolve_* do auto-update.

create or replace function public.resumo_dispositivos(p_empresa uuid default null::uuid)
 returns json
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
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
                          and coalesce(os, '') !~* 'android'
                          and btrim(coalesce(os, '')) not ilike 'macos%'),
    'versao_macos', max(left(agent_version, 10)) filter (
                        where agent_version ~ '^\d{4}\.\d{2}\.\d{2}'
                          and btrim(coalesce(os, '')) ilike 'macos%'),
    'versao_android', max(left(agent_version, 10)) filter (
                        where agent_version ~ '^\d{4}\.\d{2}\.\d{2}'
                          and os ~* 'android')
  )
  from public.v_dispositivo_status
$function$;
