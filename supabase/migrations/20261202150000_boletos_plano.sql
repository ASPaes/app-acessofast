-- AcessoFast, 02/12/2026: plano pago por BOLETO, gerado pela plataforma no painel.
--
-- POR QUE EXISTE: boleto nao entra no site nem no checkout (decisao do Ryan). Ele so
-- aparece quando um cliente pede, como a Amazonas Tecnologia (Team mensal, 02/12). Quem
-- gera e o super admin, no Financeiro da Plataforma, aba Boletos.
--
-- COMO FUNCIONA (edge boleto-plano, so super_admin):
--   * cria uma contratacao pendente em signup_intents, ja com tenant_id, igual a
--     create-renewal-prod faz para o cartao;
--   * cria no Asaas, por boleto, com externalReference = id da contratacao:
--       mensal -> assinatura (o Asaas gera e manda um boleto por mes, no mesmo dia);
--       anual  -> uma cobranca so;
--   * grava aqui o que precisa para listar e cancelar.
--   Quem libera a conta e o asaas-webhook-prod, pelo caminho que ja existia: pagamento
--   da contratacao -> apply_paid_plan (ativa, fora do teste; anual com 12 meses). A v7 do
--   webhook acha a contratacao tambem pela assinatura e reativa a conta quando uma
--   mensalidade e paga depois de vencida.
--
-- PRECO: o mesmo do site (tabela menos a oferta de lancamento). No mensal com oferta de
-- prazo, abre a promo_subscription_windows que o webhook ja sabe fechar (valor cheio
-- depois de N mensalidades pagas). Valor digitado a mao nao abre janela: fica fixo.
--
-- CLIENTE DO ASAAS: reaproveita o da conta, se ela ja tem; senao cria um novo, so do
-- AcessoFast (grupo "AcessoFast"). Nao procura pelo CNPJ: o mesmo CNPJ pode ser cliente
-- de outro produto da ASP, e ligar esse cliente a conta jogaria os pagamentos dele no
-- Financeiro do AcessoFast (pagamentos_plataforma liga por cliente).
--
-- Leitura e escrita so pela edge (service_role): RLS ligada e sem policy.

create table if not exists public.boletos_plano (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants(id) on delete cascade,
  -- A contratacao que o pagamento aplica. delete_tenant apaga as duas.
  signup_intent_id      uuid not null unique references public.signup_intents(id) on delete cascade,
  plan_code             text not null references public.plans(code),
  ciclo                 text not null check (ciclo in ('monthly', 'annual')),
  valor_cents           integer not null check (valor_cents > 0),
  -- Preco de tabela; igual a valor_cents quando nao ha desconto.
  valor_cheio_cents     integer not null check (valor_cheio_cents > 0),
  desconto_percent      integer check (desconto_percent is null or desconto_percent between 1 and 99),
  -- Mensalidades com desconto; null = sem prazo ou sem desconto.
  desconto_meses        integer check (desconto_meses is null or desconto_meses >= 1),
  primeiro_vencimento   date not null,
  email_cobranca        text not null,
  asaas_customer_id     text not null,
  -- Mensal: a assinatura. Anual: null.
  asaas_subscription_id text,
  -- A primeira cobranca (no mensal, a do primeiro mes).
  asaas_payment_id      text,
  link_fatura           text,
  link_boleto           text,
  status                text not null default 'ativo' check (status in ('ativo', 'cancelado')),
  criado_por            uuid,
  criado_em             timestamptz not null default now(),
  cancelado_por         uuid,
  cancelado_em          timestamptz,
  motivo_cancelamento   text
);

create index if not exists boletos_plano_tenant
  on public.boletos_plano (tenant_id, criado_em desc);
create unique index if not exists boletos_plano_assinatura
  on public.boletos_plano (asaas_subscription_id)
  where asaas_subscription_id is not null;

alter table public.boletos_plano enable row level security;
revoke all on public.boletos_plano from anon, authenticated;
