// AcessoFast — create-renewal-prod (v6)
// PRODUCAO. Tenant que JA EXISTE: trial->pagante, renovacao, troca de plano.
// verify_jwt = TRUE: quem chama e o admin logado. Tenant vem do JWT, nunca do body.
//
// v6 (07/12/2026) — cupom SOMA com o preco de lancamento, igual a
//   create-checkout-prod v9 (decisao do Ryan depois do caso Digi): o cupom
//   reservado desconta em cima do preco de lancamento, cada degrau arredondado.
//   O motivo "launch_offer_better" deixou de existir: cupom valido sempre entra.
//   No mensal a janela pode ter dois degraus (next_value_cents/next_months).
//
// v5 (23/10/2026) — OFERTA DE LANCAMENTO, igual a create-checkout-prod v6 do site:
//   o painel cobrava o preco de tabela enquanto o site vendia com desconto. Agora
//   launch_offer_status manda nos dois: desconto sobre o preco de tabela enquanto
//   houver vaga, por discount_months cobrancas no mensal (janela com redemption_id
//   NULL, que a asaas-webhook-prod ja sabe fechar) e uma vez no anual. Se a
//   consulta falhar, ABORTA: cobrar acima do anunciado e pior do que nao vender.
//   Nao soma com o cupom reservado: vale o maior, empate para o lancamento. O cupom
//   que perde NAO e consumido — continua reservado na conta (ver v3).
//   Como no site, vale tambem para quem ja contratou antes e volta a contratar.
//
// v4 (23/10/2026) — aceita plano com menos vagas que os usuarios ativos (ver passo 3).
//
// v3 (31/07/2026) — consome o cupom aplicado no painel:
//   A apply_promo_code_to_tenant deixa o desconto RESERVADO num
//   promo_code_redemptions com consumed_at null. Quem transforma isso em dinheiro
//   e este checkout, do mesmo jeito que a create-checkout-prod faz no site:
//   baixando items[].value, que e o unico lever de desconto do checkout do Asaas.
//
//     anual                        -> cobranca unica ja sai com desconto.
//     mensal, discount_months null -> desconto em todas as cobrancas (a semantica
//                                     de null em promo_codes).
//     mensal, discount_months = N  -> abre promo_subscription_windows; a
//                                     asaas-webhook-prod conta N cobrancas pagas
//                                     e devolve o valor cheio na assinatura.
//
//   O resgate NAO e apagado quando o checkout falha — diferente do site, aqui o
//   cupom foi aplicado deliberadamente na conta e some-lo por um 502 do Asaas
//   seria roubar um beneficio que ja e do cliente. So a amarracao com a intencao
//   e desfeita; o cupom continua reservado para a proxima tentativa. Quem fecha
//   o resgate e a apply_paid_plan, no webhook, quando a cobranca e provisionada.
//
// v2 — MAX_INSTALLMENTS 12 -> 3 (decisao de negocio jul/2026: anual pago a
// vista, cliente parcela no cartao em ate 3x; plano vale 12 meses).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const ENV = "production";
const ASAAS_API = "https://api.asaas.com/v3";
const ASAAS_CHECKOUT_BASE = "https://asaas.com/checkoutSession/show?id=";
const ASAAS_KEY = Deno.env.get("ASAAS_API_KEY_PROD")!;
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const SITE = "https://acessofast.com.br";
const PANEL = "https://app.acessofast.com.br";
const URL_SUCCESS = `${SITE}/obrigado`;
const URL_CANCEL = PANEL;
const URL_EXPIRED = PANEL;
const PAID_PLANS = ["team", "business", "scale"];  // individual=gratis, enterprise=assistido
const MAX_INSTALLMENTS = 3; // anual: valor cheio a vista p/ AcessoFast; cliente parcela ate 3x no cartao

// Piso do Asaas para cobranca no cartao. Um cupom que derrube o valor abaixo
// disso seria recusado la na frente com erro opaco.
const MIN_CHARGE_CENTS = 500;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "access-control-allow-methods": "POST, OPTIONS",
};
const j = (b, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", ...CORS } });

// (v6) Preco e janela com os descontos que valem agora. `descontos` vem na ordem
// em que se aplicam (lancamento, depois cupom), cada um { pct, months } com
// months null = sem prazo. Cada degrau arredonda: o cupom desconta do preco que
// a tela mostra, nao da tabela. Copia fiel da create-checkout-prod v9.
//
// No mensal devolve a janela que devolve o preco quando um desconto vence. Sao
// no maximo dois descontos, entao no maximo dois degraus. No anual a cobranca e
// unica e ja cobre o periodo: sem janela.
function planoDeDescontos(full_cents, descontos, mensal) {
  const valorCom = (lista) =>
    lista.reduce((v, d) => Math.round((v * (100 - d.pct)) / 100), full_cents);
  const amount_cents = valorCom(descontos);
  if (!mensal) return { amount_cents, janela: null };

  const fins = [...new Set(descontos.map((d) => d.months).filter((m) => m !== null))]
    .sort((a, b) => a - b);
  if (fins.length === 0) return { amount_cents, janela: null };

  // Valor da assinatura depois de `fim` cobrancas: so os descontos que ainda valem.
  const depoisDe = (fim) => valorCom(descontos.filter((d) => d.months === null || d.months > fim));
  return {
    amount_cents,
    janela: {
      discount_months: fins[0],
      full_value_cents: depoisDe(fins[0]),
      next_value_cents: fins.length > 1 ? depoisDe(fins[1]) : null,
      next_months: fins.length > 1 ? fins[1] - fins[0] : null,
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return j({ error: "missing_authorization" }, 401);

  let b; try { b = await req.json(); } catch { return j({ error: "invalid_json" }, 400); }
  const plan_code = String(b.plan_code ?? "").trim().toLowerCase();
  const billing_cycle = String(b.billing_cycle ?? "monthly").trim().toLowerCase();

  if (!PAID_PLANS.includes(plan_code)) return j({ error: "plan_not_purchasable" }, 400);
  if (billing_cycle !== "monthly" && billing_cycle !== "annual")
    return j({ error: "invalid_billing_cycle" }, 400);

  // 1) Identidade: o tenant vem do JWT do admin, nunca do request.
  const userClient = createClient(SB_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data: udata, error: uerr } = await userClient.auth.getUser();
  const user = udata?.user;
  if (uerr || !user) return j({ error: "unauthenticated" }, 401);

  const db = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

  const { data: prof } = await db.from("profiles")
    .select("tenant_id, role, is_active").eq("id", user.id).maybeSingle();
  if (!prof || prof.is_active === false) return j({ error: "user_inactive" }, 403);
  if (prof.role !== "admin") return j({ error: "forbidden_role" }, 403);  // so admin assina
  if (!prof.tenant_id) return j({ error: "no_tenant" }, 400);
  const tenantId = prof.tenant_id;

  // 2) Tenant + plano do catalogo
  const { data: tenant } = await db.from("tenants")
    .select("id, company_name:name, billing_email, asaas_customer_id, billing_exempt").eq("id", tenantId).maybeSingle();
  if (!tenant) return j({ error: "tenant_not_found" }, 404);
  if (tenant.billing_exempt) return j({ error: "tenant_exempt", detail: "Conta isenta de cobranca." }, 409);

  const { data: plan } = await db.from("plans")
    .select("code, name, price_month_cents, price_year_cents, max_users, is_active").eq("code", plan_code).maybeSingle();
  if (!plan || !plan.is_active) return j({ error: "unknown_plan" }, 400);

  // 3) PLANO MENOR QUE OS USUARIOS ATIVOS e permitido (23/10/2026, decisao do Ryan:
  //    nao se recusa a venda). A antiga REGRA A devolvia downgrade_blocked aqui. Agora,
  //    contratado o plano, a assign_plan grava o seat_limit menor e, enquanto sobrar
  //    usuario, ninguem da empresa conecta (private.usuarios_acima_do_plano) e o admin
  //    escolhe no painel quem fica bloqueado. Nada e apagado.

  const full_cents = billing_cycle === "annual" ? plan.price_year_cents : plan.price_month_cents;
  if (!full_cents || full_cents < 1) return j({ error: "plan_has_no_price" }, 400);

  // 4) (v3) CUPOM RESERVADO. Os beneficios usados sao os congelados no resgate:
  //    se o cupom mudou no catalogo depois, quem ja resgatou nao acompanha.
  //    Nada aqui pode impedir uma renovacao: em qualquer duvida o checkout segue
  //    com o valor cheio e a resposta diz por que o cupom nao entrou.
  let promo = null;
  let promo_skipped = null;
  {
    const { data, error } = await db.from("promo_code_redemptions")
      .select("id, code, applied_discount_percent, applied_discount_months, promo_codes(plan_codes)")
      .eq("tenant_id", tenantId)
      // Resgate do site ja nasce consumido; reservado so existe vindo do painel.
      .eq("source", "app")
      .is("consumed_at", null)
      .not("applied_discount_percent", "is", null)
      .order("redeemed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("leitura do cupom reservado falhou (nao-fatal):", error.message);
    } else if (data) {
      // O embed de um-para-muitos volta objeto; aceitar array tambem custa uma
      // linha e evita quebrar se o PostgREST mudar de ideia.
      const rel = Array.isArray(data.promo_codes) ? data.promo_codes[0] : data.promo_codes;
      const planos = rel?.plan_codes ?? null;
      if (planos !== null && !planos.includes(plan_code)) {
        promo_skipped = "plan_not_eligible";
      } else {
        promo = data;
      }
    }
  }

  // 4b) (v5) OFERTA DE LANCAMENTO — a mesma RPC que o site le para a vitrine e que a
  //     create-checkout-prod usa para cobrar. is_active ja vem combinado com "ainda
  //     ha vaga". Sem resposta, o valor certo e desconhecido: aborta.
  const { data: lo, error: loErr } = await db.rpc("launch_offer_status");
  if (loErr) {
    console.error("launch_offer_status failed:", loErr.message);
    return j({ error: "db_error", detail: loErr.message }, 500);
  }
  const oferta = Array.isArray(lo) ? lo[0] : lo;
  const launch_percent = oferta?.is_active ? (oferta.discount_percent ?? null) : null;
  // null = sem prazo (o preco de lancamento valeria enquanto a assinatura durasse).
  const launch_months = launch_percent === null ? null : (oferta.discount_months ?? null);

  // 4c) (v6) Lancamento e cupom SE SOMAM: o cupom entra em cima do preco de
  //     lancamento. Ate a v5 valia so o maior e o cupom menor ficava guardado.
  const mensal = billing_cycle === "monthly";
  const usa_lancamento = launch_percent !== null;
  const descontos = [];
  if (usa_lancamento) descontos.push({ pct: launch_percent, months: launch_months });
  if (promo) {
    const comCupom = [
      ...descontos,
      { pct: promo.applied_discount_percent, months: promo.applied_discount_months },
    ];
    if (planoDeDescontos(full_cents, comCupom, mensal).amount_cents < MIN_CHARGE_CENTS) {
      // O Asaas recusaria a cobranca. Melhor renovar sem o cupom e mante-lo
      // reservado do que travar o cliente.
      promo_skipped = "discount_too_large";
      promo = null;
    } else {
      descontos.splice(0, descontos.length, ...comCupom);
    }
  }
  const { amount_cents, janela } = planoDeDescontos(full_cents, descontos, mensal);
  if (usa_lancamento && amount_cents < MIN_CHARGE_CENTS) {
    console.error("desconto de lancamento abaixo do minimo do Asaas:", plan_code, amount_cents);
    return j({ error: "amount_below_minimum" }, 400);
  }

  const discount_source = usa_lancamento && promo
    ? "launch+promo"
    : usa_lancamento ? "launch" : promo ? "promo" : null;
  // Desconto total sobre a tabela, so para a resposta (30% + 20% = 44%).
  const applied_percent = discount_source === null
    ? null
    : Math.round((1 - amount_cents / full_cents) * 1000) / 10;
  const applied_months = janela?.discount_months ?? null;

  // A janela so existe no mensal com algum prazo. No anual a cobranca e unica; no
  // mensal sem prazo o desconto vale enquanto a assinatura durar, que e o que o
  // value reduzido ja faz.
  const precisaJanela = janela !== null;

  // 5) Intencao JA COM tenant_id: e esse campo que faz o webhook chamar apply_paid_plan.
  const { data: intent, error: intentErr } = await db.from("signup_intents").insert({
    company_name: tenant.company_name, admin_email: tenant.billing_email ?? user.email,
    consent: true, plan_code, billing_cycle, amount_cents,
    status: "pending", environment: ENV, tenant_id: tenantId,
  }).select("id").single();
  if (intentErr) return j({ error: "db_error", detail: intentErr.message }, 500);

  // Desfaz so o que este checkout criou. O resgate continua vivo e reservado.
  let windowId = null;
  const desfazer = async (motivo) => {
    if (windowId) {
      const { error } = await db.from("promo_subscription_windows")
        .update({ status: "cancelled" }).eq("id", windowId);
      if (error) console.error("cancelar janela falhou:", error.message);
    }
    if (promo) {
      const { error } = await db.from("promo_code_redemptions")
        .update({ consumed_intent_id: null }).eq("id", promo.id);
      if (error) console.error("soltar resgate falhou:", error.message);
    }
    await db.from("signup_intents")
      .update({ status: "failed", failure_reason: motivo }).eq("id", intent.id);
  };

  if (promo) {
    const { error } = await db.from("promo_code_redemptions")
      .update({ consumed_intent_id: intent.id }).eq("id", promo.id);
    if (error) {
      // Sem essa amarracao a apply_paid_plan nao fecharia o resgate e o desconto
      // voltaria a valer na renovacao seguinte.
      await desfazer(`promo_link_failed: ${error.message}`);
      return j({ error: "db_error", detail: error.message }, 500);
    }
  }

  if (precisaJanela) {
    // (v5) Lancamento abre a janela com redemption_id NULL, como no site.
    // (v6) Com cupom no preco ela aponta para o resgate.
    const { data: wid, error: wErr } = await db.rpc("promo_window_open", {
      p_redemption_id: promo ? promo.id : null,
      p_signup_intent_id: intent.id,
      p_full_value_cents: janela.full_value_cents,
      p_discounted_value_cents: amount_cents,
      p_discount_months: janela.discount_months,
      p_environment: ENV,
      p_next_value_cents: janela.next_value_cents,
      p_next_months: janela.next_months,
    });
    if (wErr) {
      // Sem a janela o desconto de N meses viraria vitalicio na assinatura.
      console.error("promo_window_open failed:", wErr.message);
      await desfazer(`promo_window_open_failed: ${wErr.message}`);
      return j({ error: "db_error", detail: wErr.message }, 500);
    }
    windowId = wid;
  }

  // 6) Checkout no Asaas. Anual = DETACHED+INSTALLMENT (ate 3x); mensal = assinatura recorrente.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const partesDesconto = [];
  if (usa_lancamento) partesDesconto.push(`Preco de lancamento ${launch_percent}% OFF`);
  if (promo) partesDesconto.push(`${promo.applied_discount_percent}% OFF (${promo.code})`);
  const sufixoDesconto = partesDesconto.length ? ` — ${partesDesconto.join(" + ")}` : "";
  const payload = {
    billingTypes: ["CREDIT_CARD"],
    minutesToExpire: 60,
    externalReference: intent.id,
    callback: { successUrl: URL_SUCCESS, cancelUrl: URL_CANCEL, expiredUrl: URL_EXPIRED },
    items: [{
      name: plan.name,
      description: `${billing_cycle === "annual" ? "Plano anual" : "Assinatura mensal"} — ${plan.name}${sufixoDesconto}`,
      quantity: 1, value: amount_cents / 100,
    }],
    ...(tenant.asaas_customer_id ? { customer: tenant.asaas_customer_id } : {}),
  };
  if (billing_cycle === "annual") {
    payload.chargeTypes = ["DETACHED", "INSTALLMENT"];
    payload.installment = { maxInstallmentCount: MAX_INSTALLMENTS };
  } else {
    payload.chargeTypes = ["RECURRENT"];
    payload.subscription = { cycle: "MONTHLY", nextDueDate: today };
  }

  let res, body;
  try {
    res = await fetch(`${ASAAS_API}/checkouts`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json",
                 access_token: ASAAS_KEY, "User-Agent": "AcessoFast/1.0" },
      body: JSON.stringify(payload),
    });
    body = await res.json();
  } catch (e) {
    await desfazer("asaas_unreachable");
    return j({ error: "asaas_unreachable", detail: String(e) }, 502);
  }
  if (!res.ok || !body?.id) {
    await desfazer(`asaas_${res.status}: ${JSON.stringify(body?.errors ?? body).slice(0, 400)}`);
    return j({ error: "asaas_error", status: res.status, detail: body?.errors ?? null }, 502);
  }

  await db.from("signup_intents").update({ asaas_checkout_id: body.id }).eq("id", intent.id);
  return j({
    ok: true,
    intent_id: intent.id,
    checkout_url: ASAAS_CHECKOUT_BASE + body.id,
    amount_cents,
    full_amount_cents: full_cents,
    promo_code: promo?.code ?? null,
    discount_percent: promo?.applied_discount_percent ?? null,
    discount_months: promo?.applied_discount_months ?? null,
    promo_skipped,
    // (v5) O que de fato entrou no preco, nos mesmos nomes da create-checkout-prod.
    applied_discount_percent: applied_percent,
    applied_discount_months: applied_months,
    discount_source,
    launch_discount_percent: launch_percent,
    launch_discount_months: launch_months,
  });
});
