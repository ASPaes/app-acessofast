-- Compra pelo site com o CNPJ de uma conta que ja existe (caso Digi Office, 06/12/2026).
--
-- O que acontecia: o Pedro, da Digi Office, assinou o Scale mensal pelo site com
-- um e-mail que nao e usuario da conta (pedro@, a conta e do rafael@ e do
-- jonathan@). O checkout do site so recusa e-mail ja cadastrado (v8), entao abriu
-- a cobranca como conta NOVA. No pagamento, o webhook (passo 11) tentaria criar
-- empresa nova com o CNPJ da Digi: tenants_cnpj_key recusa (provision_failed), o
-- cliente fica cobrado e sem plano. Se o pagador digitasse outro documento no
-- Asaas, nascia uma segunda Digi Office.
--
-- Decisao do Ryan (07/12/2026): mesmo CNPJ = a compra vai para a conta que ja
-- existe, e o site explica isso antes do pagamento.
--
-- Duas pecas, so para service_role (as edge functions):
--
--   conta_por_cnpj             -> a create-checkout-prod consulta o CNPJ do
--                                formulario. 'elegivel' = a intencao nasce com o
--                                tenant_id da conta e o webhook aplica o plano nela
--                                (passo 9, como a renovacao do painel). Os outros
--                                motivos viram recusa antes de cobrar.
--
--   vincular_intencao_ao_admin -> rede de seguranca no webhook, para quem nao
--                                informou CNPJ no site: o passo 11 grava na
--                                intencao o CPF/CNPJ do cliente do Asaas e chama
--                                esta funcao. Antes ela so casava pelo e-mail do
--                                admin; agora, se o e-mail nao e admin de conta
--                                nenhuma, casa pelo CNPJ. Sem conta com o CNPJ,
--                                devolve 'email_nao_e_admin' como antes, e o
--                                webhook segue para a conta nova.
--
-- Quando a compra pode ir para a conta: a MESMA regra que ja valia para o e-mail.
-- Conta ativa, nao isenta e que nao paga plano agora (teste, gratis, creditos ou
-- suspensa). Conta pagando plano trocaria plano e vencimento por cima do que ja
-- foi pago: o site recusa e manda para o painel; no webhook a intencao fica
-- 'failed' com o motivo, para revisao.
--
-- So CNPJ (14 digitos). O CPF nunca e gravado em tenants.cnpj pelo funil (a
-- unica conta com 11 digitos ali e uma Individual montada a mao).

-- ---------------------------------------------------------------------
-- 1. Regra unica: a conta pode receber uma compra feita fora do painel?
-- ---------------------------------------------------------------------
create or replace function private.motivo_conta_para_compra(t public.tenants)
returns text
language sql
stable
set search_path to ''
as $$
  select case
    when not t.is_active then 'conta_inativa'
    when t.billing_exempt
         and (t.billing_exempt_until is null or t.billing_exempt_until > now()) then 'conta_isenta'
    when t.is_trial
         or t.billing_mode in ('free'::public.billing_mode, 'credits'::public.billing_mode)
         or t.billing_status = 'suspended' then 'elegivel'
    else 'conta_pagante'
  end
$$;

revoke all on function private.motivo_conta_para_compra(public.tenants) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Consulta do checkout do site
-- ---------------------------------------------------------------------
-- motivo: sem_conta | elegivel | conta_pagante | conta_isenta | conta_inativa
create or replace function public.conta_por_cnpj(p_cnpj text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g');
  t      public.tenants%rowtype;
begin
  if length(v_cnpj) <> 14 then
    return jsonb_build_object('motivo', 'sem_conta');
  end if;
  -- tenants_cnpj_key garante uma conta por CNPJ.
  select * into t from public.tenants where cnpj = v_cnpj;
  if t.id is null then
    return jsonb_build_object('motivo', 'sem_conta');
  end if;
  return jsonb_build_object('motivo', private.motivo_conta_para_compra(t), 'tenant_id', t.id);
end;
$$;

revoke all on function public.conta_por_cnpj(text) from public, anon, authenticated;
grant execute on function public.conta_por_cnpj(text) to service_role;

-- ---------------------------------------------------------------------
-- 3. Rede de seguranca do webhook: e-mail do admin, depois CNPJ
-- ---------------------------------------------------------------------
-- Motivos que o asaas-webhook-prod v7 entende: vinculada e ja_vinculada (aplica o
-- plano na conta), ja_provisionada, email_nao_e_admin (conta nova) e qualquer
-- outro (intencao 'failed' com "conta_existente: <motivo>", para revisao). Os
-- novos cnpj_conta_* caem neste ultimo, sem mudar a edge.
create or replace function public.vincular_intencao_ao_admin(p_intent_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_i      public.signup_intents%rowtype;
  v_n      integer;
  v_tid    uuid;
  v_cnpj   text;
  v_motivo text;
  t        public.tenants%rowtype;
begin
  select * into v_i from public.signup_intents where id = p_intent_id for update;
  if not found then
    return jsonb_build_object('motivo', 'intent_not_found');
  end if;
  if v_i.tenant_id is not null then
    return jsonb_build_object('motivo', 'ja_vinculada', 'tenant_id', v_i.tenant_id);
  end if;
  if v_i.status = 'provisioned' then
    return jsonb_build_object('motivo', 'ja_provisionada');
  end if;

  select count(*)::int, (array_agg(p.tenant_id))[1]
    into v_n, v_tid
    from public.profiles p
   where lower(p.email) = lower(btrim(coalesce(v_i.admin_email, '')))
     and p.role = 'admin'::public.user_role
     and p.is_active
     and p.tenant_id is not null;

  if v_n > 1 then
    return jsonb_build_object('motivo', 'email_em_varias_contas');
  end if;

  if v_n = 1 then
    select * into t from public.tenants where id = v_tid for update;
    v_motivo := private.motivo_conta_para_compra(t);
    if v_motivo <> 'elegivel' then
      return jsonb_build_object('motivo', v_motivo, 'tenant_id', v_tid);
    end if;
  else
    -- (07/12/2026) E-mail novo, ou de tecnico/super admin: tenta o CNPJ, que o
    -- webhook acabou de copiar do cliente do Asaas (ou que veio do site).
    v_cnpj := regexp_replace(coalesce(v_i.cnpj, ''), '\D', '', 'g');
    if length(v_cnpj) = 14 then
      select * into t from public.tenants where cnpj = v_cnpj for update;
    end if;
    if t.id is null then
      return jsonb_build_object('motivo', 'email_nao_e_admin');
    end if;
    v_tid := t.id;
    v_motivo := private.motivo_conta_para_compra(t);
    if v_motivo <> 'elegivel' then
      return jsonb_build_object('motivo', 'cnpj_' || v_motivo, 'tenant_id', v_tid);
    end if;
  end if;

  update public.signup_intents
     set tenant_id = v_tid, updated_at = now()
   where id = p_intent_id;

  return jsonb_build_object('motivo', 'vinculada', 'tenant_id', v_tid);
end;
$$;

revoke all on function public.vincular_intencao_ao_admin(uuid) from public, anon, authenticated;
grant execute on function public.vincular_intencao_ao_admin(uuid) to service_role;
