-- Velocidade das listas: a regra de acesso avaliada UMA vez por consulta, e a
-- normalização da busca embutida na consulta. Nenhuma regra muda de sentido.
--
-- 1) Políticas de leitura. Escritas como `private.is_super_admin() OR tenant_id =
--    private.current_tenant_id()`, o Postgres chama as duas funções (SECURITY
--    DEFINER, que consultam profiles) para CADA linha lida. Entre parênteses com
--    SELECT, viram um InitPlan: calculadas uma vez e reaproveitadas. O resultado é o
--    mesmo, porque as funções são STABLE e só dependem de auth.uid(), que não muda
--    dentro da consulta. É a forma recomendada pelo Supabase para RLS.
--    Medido em 01/12/2026, super_admin: ler clients inteira caiu de 62 ms para
--    1,4 ms. Só as políticas de SELECT das tabelas que a tela de Dispositivos e a
--    escolha de cliente leem; as de escrita ficam como estão.
--
-- 2) private.normalizar_busca sem `SET search_path`: essa cláusula impede o
--    Postgres de embutir a função SQL na consulta, e ela virava uma chamada completa
--    por linha (buscar_clientes: 137 ms → 87 ms só com isso). Sem a cláusula, todas
--    as funções do corpo vão com `pg_catalog.` explícito, então mudar o search_path
--    de quem chama não troca nenhuma delas.

create or replace function private.normalizar_busca(p text)
returns text
language sql
immutable
parallel safe
as $$
  select pg_catalog.regexp_replace(
    pg_catalog.translate(pg_catalog.lower(coalesce(p, '')),
      'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ',
      'aaaaaaeeeeiiiiooooouuuucnyy'),
    '[^a-z0-9]', '', 'g')
$$;

alter policy address_book_select on public.address_book
  using ((select private.is_super_admin()) or tenant_id = (select private.current_tenant_id()));

alter policy clients_select on public.clients
  using ((select private.is_super_admin()) or tenant_id = (select private.current_tenant_id()));

alter policy dma_select on public.device_marker_assignments
  using ((select private.is_super_admin()) or tenant_id = (select private.current_tenant_id()));

alter policy tenants_select on public.tenants
  using ((select private.is_super_admin()) or id = (select private.current_tenant_id()));

alter policy device_favorites_select_own on public.device_favorites
  using (user_id = (select auth.uid()));

alter policy conn_logs_select on public.connection_logs
  using (
    (select private.is_super_admin())
    or ((select private.current_app_role()) = 'admin'::public.user_role
        and tenant_id = (select private.current_tenant_id()))
    or technician_id = (select auth.uid())
  );
