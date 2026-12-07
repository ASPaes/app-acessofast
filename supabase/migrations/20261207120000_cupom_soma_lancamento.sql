-- AcessoFast — cupom em cima do preco de lancamento (07/12/2026)
--
-- POR QUE
-- Ate aqui o checkout aplicava so o MAIOR desconto entre o preco de lancamento
-- (30%) e o cupom. Um cupom de 20% perdia, o cliente pagava o mesmo que sem ele e
-- o uso era gasto do mesmo jeito (caso Digi, DIGI2026, 06/12). Decisao do Ryan
-- (07/12): o cupom desconta EM CIMA do preco de lancamento, que e o preco que a
-- pessoa ve no site.
--
-- O QUE MUDA AQUI
-- No mensal, cada desconto pode ter prazo proprio: o lancamento vale 12
-- cobrancas, o cupom pode valer N ou todas. Com os dois somados o valor da
-- assinatura pode mudar duas vezes (ex.: lancamento 12 e cupom 3 -> com os dois
-- ate a 3a, so o lancamento ate a 12a, tabela depois). A janela ganha um segundo
-- degrau opcional: next_value_cents / next_months.
--
-- Quem fecha o degrau continua sendo a asaas-webhook-prod (e o
-- promo-restore-sweep, de reserva): ao atingir discount_months ela poe
-- full_value_cents na assinatura e chama promo_window_mark_restored. Com segundo
-- degrau, essa funcao em vez de encerrar a janela passa ao proximo: o valor que
-- acabou de entrar vira o "com desconto", next_value_cents vira o alvo e o prazo
-- soma (payments_counted segue acumulando). Nenhuma das duas edges muda.

alter table public.promo_subscription_windows
  add column if not exists next_value_cents integer,
  add column if not exists next_months integer;

alter table public.promo_subscription_windows
  add constraint ck_promo_window_proximo_degrau check (
    (next_value_cents is null and next_months is null)
    or (next_value_cents is not null and next_months >= 1 and next_value_cents > full_value_cents)
  );

comment on column public.promo_subscription_windows.next_value_cents is
  'Segundo degrau (cupom somado ao lancamento com prazos diferentes): valor da assinatura depois de next_months cobrancas alem de discount_months. null = janela de um degrau.';
comment on column public.promo_subscription_windows.next_months is
  'Cobrancas pagas do segundo degrau. Ao passar de degrau, soma em discount_months.';

-- Assinatura nova com dois parametros opcionais. A de 6 sai do caminho antes do
-- CREATE: duas sobrecargas fariam o PostgREST recusar a chamada de 6 argumentos
-- como ambigua (boleto-plano e as edges antigas chamam assim). Ela e renomeada,
-- nao apagada (a ferramenta do banco recusa DROP): fica sem uso.
alter function public.promo_window_open(uuid, uuid, integer, integer, integer, text)
  rename to promo_window_open_6args_antiga;

create function public.promo_window_open(
  p_redemption_id uuid,
  p_signup_intent_id uuid,
  p_full_value_cents integer,
  p_discounted_value_cents integer,
  p_discount_months integer,
  p_environment text default 'production',
  p_next_value_cents integer default null,
  p_next_months integer default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_id uuid;
begin
  insert into public.promo_subscription_windows (
    redemption_id, signup_intent_id, full_value_cents,
    discounted_value_cents, discount_months, environment,
    next_value_cents, next_months
  ) values (
    p_redemption_id, p_signup_intent_id, p_full_value_cents,
    p_discounted_value_cents, p_discount_months, coalesce(p_environment, 'production'),
    p_next_value_cents, p_next_months
  )
  returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function public.promo_window_open(uuid, uuid, integer, integer, integer, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.promo_window_open(uuid, uuid, integer, integer, integer, text, integer, integer)
  to service_role;

-- Encerrar ou passar ao segundo degrau. No UPDATE todo lado direito le o valor
-- ANTIGO da linha, entao a ordem das atribuicoes nao importa.
--
-- So age se o degrau ainda esta vencido (active e payments_counted >=
-- discount_months). Sem isso, CONFIRMED e RECEIVED da mesma cobranca chegando
-- juntos chamariam esta funcao duas vezes: a primeira passaria ao segundo degrau
-- e a segunda encerraria a janela, deixando a assinatura no valor intermediario
-- para sempre. Com um degrau so, a segunda chamada ja era inofensiva.
create or replace function public.promo_window_mark_restored(p_window_id uuid)
returns void
language sql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
  update public.promo_subscription_windows
     set status                 = case when next_value_cents is null then 'restored' else 'active' end,
         restored_at            = case when next_value_cents is null then now() else restored_at end,
         discounted_value_cents = case when next_value_cents is null then discounted_value_cents
                                       else full_value_cents end,
         full_value_cents       = coalesce(next_value_cents, full_value_cents),
         discount_months        = case when next_value_cents is null then discount_months
                                       else discount_months + next_months end,
         -- Degrau novo, tentativas novas: as falhas do PUT anterior nao contam.
         attempts               = case when next_value_cents is null then attempts else 0 end,
         next_value_cents       = null,
         next_months            = null,
         last_error             = null
   where id = p_window_id
     and status = 'active'
     and payments_counted >= discount_months;
$function$;
