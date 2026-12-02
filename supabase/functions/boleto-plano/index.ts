// AcessoFast — boleto-plano (v1, 02/12/2026)
// PRODUCAO. Plano pago por BOLETO, gerado pela plataforma no Financeiro (aba Boletos).
// verify_jwt = TRUE e, alem disso, so super_admin (conferido em profiles, nao no JWT).
//
// Boleto nao existe no site nem no checkout, de proposito: so aparece quando um cliente
// pede (Amazonas Tecnologia, Team mensal, 02/12/2026). Regras e tabela em
// supabase/migrations/20261202150000_boletos_plano.sql.
//
// Acoes (POST { action, ... }):
//   criar    { tenant_id, plan_code, ciclo, vencimento, valor_cents?, email? }
//   listar   -> boletos + cobrancas lidas do Asaas na hora (link, vencimento, situacao)
//   cancelar { id, motivo }
//
// Quem libera a conta e o asaas-webhook-prod: a cobranca leva externalReference = id da
// contratacao (signup_intents), e o pagamento cai no apply_paid_plan, como no cartao.
import { createClient } from "npm:@supabase/supabase-js@2";

const ENV = "production";
const ASAAS_API = "https://api.asaas.com/v3";
const ASAAS_KEY = Deno.env.get("ASAAS_API_KEY_PROD")!;
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const PAID_PLANS = ["team", "business", "scale"];
const CICLOS = ["monthly", "annual"];
// Piso de cobranca do Asaas.
const MIN_CHARGE_CENTS = 500;
// Vencimento mais distante aceito no primeiro boleto.
const MAX_DIAS_VENCIMENTO = 60;
const MARCA = "AcessoFast";
const GRUPO = "AcessoFast";
const PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "access-control-allow-methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", ...CORS } });

type Asaas = { ok: boolean; status: number; body: any };

async function asaas(method: string, path: string, body?: unknown): Promise<Asaas> {
  try {
    const r = await fetch(`${ASAAS_API}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        access_token: ASAAS_KEY,
        "User-Agent": "AcessoFast/1.0",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const resp = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, body: resp };
  } catch (e) {
    return { ok: false, status: 0, body: { errors: [{ description: `asaas_unreachable: ${String(e)}` }] } };
  }
}

function erroAsaas(r: Asaas): string {
  const errs = r.body?.errors;
  if (Array.isArray(errs) && errs.length) {
    return errs.map((e: any) => e?.description ?? e?.code ?? "").filter(Boolean).join("; ").slice(0, 400);
  }
  return `asaas_${r.status}`;
}

/** Dia de hoje em Brasilia, AAAA-MM-DD. */
function hojeBr(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Mesmo dia do mes seguinte; 31/01 vira 28 ou 29/02. */
function somarUmMes(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  const alvo = new Date(Date.UTC(a, m, Math.min(d, ultimo)));
  return alvo.toISOString().slice(0, 10);
}

function comMarca(nome: string | null | undefined): string {
  const n = String(nome ?? "").trim();
  if (!n) return MARCA;
  return n.toLowerCase().startsWith(MARCA.toLowerCase()) ? n : `${MARCA} ${n}`;
}

const isento = (t: any) =>
  !!t?.billing_exempt && (!t.billing_exempt_until || new Date(t.billing_exempt_until) > new Date());

/** So o que a tela precisa de cada cobranca do Asaas. */
function cobrancaDe(p: any) {
  return {
    id: p.id,
    vencimento: p.dueDate ?? null,
    valor_cents: p.value !== undefined && p.value !== null ? Math.round(Number(p.value) * 100) : null,
    status: p.status ?? null,
    forma: p.billingType ?? null,
    pago_em: p.clientPaymentDate ?? p.paymentDate ?? p.confirmedDate ?? null,
    link_fatura: p.invoiceUrl ?? null,
    link_boleto: p.bankSlipUrl ?? null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return j({ error: "missing_authorization" }, 401);

  const userClient = createClient(SB_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data: udata, error: uerr } = await userClient.auth.getUser();
  const user = udata?.user;
  if (uerr || !user) return j({ error: "unauthenticated" }, 401);

  const db = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

  // GUARDA: so super_admin, lido do banco.
  const { data: prof } = await db.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (!prof || prof.is_active === false || prof.role !== "super_admin") return j({ error: "forbidden" }, 403);

  let b: any;
  try { b = await req.json(); } catch { return j({ error: "invalid_json" }, 400); }
  const action = String(b?.action ?? "");

  // -------------------------------------------------------------------------
  // listar
  // -------------------------------------------------------------------------
  if (action === "listar") {
    const { data: rows, error } = await db.from("boletos_plano")
      .select("*, tenants(name, billing_status, is_trial, plan_expires_at), signup_intents(status, provisioned_at), plans(name)")
      .order("criado_em", { ascending: false })
      .limit(30);
    if (error) return j({ error: "db_error", detail: error.message }, 500);

    const boletos = await Promise.all((rows ?? []).map(async (r: any) => {
      let cobrancas: ReturnType<typeof cobrancaDe>[] = [];
      let erro_asaas: string | null = null;
      if (r.asaas_subscription_id) {
        const res = await asaas("GET", `/payments?subscription=${encodeURIComponent(r.asaas_subscription_id)}&limit=24`);
        if (res.ok) cobrancas = (res.body?.data ?? []).filter((p: any) => !p.deleted).map(cobrancaDe);
        else erro_asaas = erroAsaas(res);
      } else if (r.asaas_payment_id) {
        const res = await asaas("GET", `/payments/${encodeURIComponent(r.asaas_payment_id)}`);
        if (res.ok && !res.body?.deleted) cobrancas = [cobrancaDe(res.body)];
        else if (!res.ok && res.status !== 404) erro_asaas = erroAsaas(res);
      }
      cobrancas.sort((x, y) => String(y.vencimento ?? "").localeCompare(String(x.vencimento ?? "")));
      return {
        id: r.id,
        tenant_id: r.tenant_id,
        empresa: r.tenants?.name ?? null,
        conta_status: r.tenants?.billing_status ?? null,
        conta_em_teste: r.tenants?.is_trial ?? null,
        conta_vence_em: r.tenants?.plan_expires_at ?? null,
        contratacao_status: r.signup_intents?.status ?? null,
        liberado_em: r.signup_intents?.provisioned_at ?? null,
        plan_code: r.plan_code,
        plano: r.plans?.name ?? r.plan_code,
        ciclo: r.ciclo,
        valor_cents: r.valor_cents,
        valor_cheio_cents: r.valor_cheio_cents,
        desconto_percent: r.desconto_percent,
        desconto_meses: r.desconto_meses,
        primeiro_vencimento: r.primeiro_vencimento,
        email_cobranca: r.email_cobranca,
        link_fatura: r.link_fatura,
        link_boleto: r.link_boleto,
        status: r.status,
        criado_em: r.criado_em,
        cancelado_em: r.cancelado_em,
        motivo_cancelamento: r.motivo_cancelamento,
        cobrancas,
        erro_asaas,
      };
    }));
    return j({ ok: true, boletos });
  }

  // -------------------------------------------------------------------------
  // criar
  // -------------------------------------------------------------------------
  if (action === "criar") {
    const tenantId = String(b.tenant_id ?? "");
    const planCode = String(b.plan_code ?? "").trim().toLowerCase();
    const ciclo = String(b.ciclo ?? "").trim().toLowerCase();
    const vencimento = String(b.vencimento ?? "").trim();
    const valorDigitado = b.valor_cents === undefined || b.valor_cents === null ? null : Number(b.valor_cents);

    if (!PAID_PLANS.includes(planCode)) return j({ error: "plano_invalido" }, 400);
    if (!CICLOS.includes(ciclo)) return j({ error: "ciclo_invalido" }, 400);
    const hoje = hojeBr();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento) || vencimento < hoje
        || vencimento > somarDias(hoje, MAX_DIAS_VENCIMENTO)) {
      return j({ error: "vencimento_invalido" }, 400);
    }
    if (valorDigitado !== null && (!Number.isInteger(valorDigitado) || valorDigitado < MIN_CHARGE_CENTS)) {
      return j({ error: "valor_invalido" }, 400);
    }

    const { data: t } = await db.from("tenants")
      .select("id, name, cnpj, billing_email, is_active, billing_exempt, billing_exempt_until, asaas_customer_id, asaas_subscription_id")
      .eq("id", tenantId).maybeSingle();
    if (!t) return j({ error: "conta_nao_encontrada" }, 404);
    if (!t.is_active) return j({ error: "conta_inativa" }, 409);
    if (isento(t)) return j({ error: "conta_isenta" }, 409);
    const cnpj = String(t.cnpj ?? "").replace(/\D/g, "");
    if (cnpj.length !== 11 && cnpj.length !== 14) return j({ error: "conta_sem_cnpj" }, 409);
    // Assinatura nova por cima da antiga deixaria as duas cobrando.
    if (ciclo === "monthly" && t.asaas_subscription_id) return j({ error: "ja_tem_assinatura" }, 409);

    // Um boleto esperando pagamento por conta: evita gerar dois por engano.
    const { data: abertos } = await db.from("boletos_plano")
      .select("id, signup_intents(status)").eq("tenant_id", t.id).eq("status", "ativo");
    if ((abertos ?? []).some((x: any) => x.signup_intents?.status === "pending")) {
      return j({ error: "ja_tem_boleto" }, 409);
    }

    let email = String(b.email ?? "").trim().toLowerCase();
    if (!email) email = String(t.billing_email ?? "").trim().toLowerCase();
    if (!email) {
      const { data: adm } = await db.from("profiles").select("email")
        .eq("tenant_id", t.id).eq("role", "admin").eq("is_active", true)
        .order("created_at").limit(1).maybeSingle();
      email = String(adm?.email ?? "").trim().toLowerCase();
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return j({ error: "email_invalido" }, 400);

    const { data: plan } = await db.from("plans")
      .select("code, name, price_month_cents, price_year_cents, is_active").eq("code", planCode).maybeSingle();
    if (!plan || !plan.is_active) return j({ error: "plano_invalido" }, 400);
    const cheio = ciclo === "annual" ? plan.price_year_cents : plan.price_month_cents;
    if (!cheio || cheio < MIN_CHARGE_CENTS) return j({ error: "plano_sem_preco" }, 400);

    // Oferta de lancamento: a mesma RPC do site e da create-renewal-prod. Sem resposta,
    // o preco certo e desconhecido: aborta.
    const { data: lo, error: loErr } = await db.rpc("launch_offer_status");
    if (loErr) return j({ error: "db_error", detail: loErr.message }, 500);
    const oferta = Array.isArray(lo) ? lo[0] : lo;
    const pct: number | null = oferta?.is_active ? (oferta.discount_percent ?? null) : null;
    const comOferta = pct !== null ? Math.round((cheio * (100 - pct)) / 100) : cheio;
    const valor = valorDigitado ?? comOferta;
    const usaOferta = pct !== null && valor === comOferta;
    const descontoMeses = usaOferta && ciclo === "monthly" ? (oferta.discount_months ?? null) : null;
    // Janela so no mensal com prazo; valor digitado fica fixo.
    const precisaJanela = descontoMeses !== null;

    const descricao = `${comMarca(plan.name)} · ${ciclo === "annual" ? "Plano anual" : "Plano mensal"}`;

    const { data: intent, error: iErr } = await db.from("signup_intents").insert({
      company_name: t.name, cnpj, admin_email: email, consent: true,
      plan_code: planCode, billing_cycle: ciclo, amount_cents: valor,
      status: "pending", environment: ENV, tenant_id: t.id,
    }).select("id").single();
    if (iErr) return j({ error: "db_error", detail: iErr.message }, 500);

    let windowId: string | null = null;
    const desfazer = async (motivo: string) => {
      if (windowId) {
        const { error } = await db.from("promo_subscription_windows").update({ status: "cancelled" }).eq("id", windowId);
        if (error) console.error("cancelar janela falhou:", error.message);
      }
      await db.from("signup_intents").update({ status: "failed", failure_reason: motivo }).eq("id", intent.id);
    };

    // Cliente do Asaas: o da conta, ou um novo so do AcessoFast (ver a migracao).
    let customerId: string | null = t.asaas_customer_id ?? null;
    if (!customerId) {
      const c = await asaas("POST", "/customers", {
        name: t.name, cpfCnpj: cnpj, email, externalReference: t.id, groupName: GRUPO,
      });
      if (!c.ok || !c.body?.id) {
        const d = erroAsaas(c);
        await desfazer(`boleto: cliente recusado: ${d}`);
        return j({ error: "asaas_error", detail: d }, 502);
      }
      customerId = c.body.id;
    }

    if (precisaJanela) {
      const { data: wid, error: wErr } = await db.rpc("promo_window_open", {
        p_redemption_id: null,
        p_signup_intent_id: intent.id,
        p_full_value_cents: cheio,
        p_discounted_value_cents: valor,
        p_discount_months: descontoMeses,
        p_environment: ENV,
      });
      if (wErr) {
        // Sem a janela, o desconto de N meses viraria vitalicio.
        await desfazer(`boleto: promo_window_open: ${wErr.message}`);
        return j({ error: "db_error", detail: wErr.message }, 500);
      }
      windowId = wid as string;
    }

    let subscriptionId: string | null = null;
    let primeira: any = null;
    if (ciclo === "monthly") {
      const s = await asaas("POST", "/subscriptions", {
        customer: customerId, billingType: "BOLETO", value: valor / 100,
        nextDueDate: vencimento, cycle: "MONTHLY", description: descricao,
        externalReference: intent.id,
      });
      if (!s.ok || !s.body?.id) {
        const d = erroAsaas(s);
        await desfazer(`boleto: assinatura recusada: ${d}`);
        return j({ error: "asaas_error", detail: d }, 502);
      }
      subscriptionId = s.body.id;
      // O Asaas gera a primeira cobranca junto com a assinatura.
      const ps = await asaas("GET", `/subscriptions/${subscriptionId}/payments`);
      const lista = ps.ok ? (ps.body?.data ?? []) : [];
      primeira = lista.find((p: any) => p.dueDate === vencimento) ?? lista[0] ?? null;
    } else {
      const p = await asaas("POST", "/payments", {
        customer: customerId, billingType: "BOLETO", value: valor / 100,
        dueDate: vencimento, description: descricao, externalReference: intent.id,
      });
      if (!p.ok || !p.body?.id) {
        const d = erroAsaas(p);
        await desfazer(`boleto: cobranca recusada: ${d}`);
        return j({ error: "asaas_error", detail: d }, 502);
      }
      primeira = p.body;
    }

    // A partir daqui o boleto existe no Asaas: erro de banco vira log, nunca desfaz.
    await db.from("signup_intents").update({
      asaas_customer_id: customerId,
      asaas_subscription_id: subscriptionId,
      asaas_payment_id: primeira?.id ?? null,
      updated_at: new Date().toISOString(),
    }).eq("id", intent.id);

    if (windowId && subscriptionId) {
      const { error } = await db.from("promo_subscription_windows")
        .update({ asaas_subscription_id: subscriptionId, status: "active", updated_at: new Date().toISOString() })
        .eq("id", windowId);
      if (error) console.error("ligar janela a assinatura falhou:", error.message);
    }

    const { data: row, error: rErr } = await db.from("boletos_plano").insert({
      tenant_id: t.id,
      signup_intent_id: intent.id,
      plan_code: planCode,
      ciclo,
      valor_cents: valor,
      valor_cheio_cents: cheio,
      desconto_percent: usaOferta ? pct : null,
      desconto_meses: descontoMeses,
      primeiro_vencimento: vencimento,
      email_cobranca: email,
      asaas_customer_id: customerId,
      asaas_subscription_id: subscriptionId,
      asaas_payment_id: primeira?.id ?? null,
      link_fatura: primeira?.invoiceUrl ?? null,
      link_boleto: primeira?.bankSlipUrl ?? null,
      criado_por: user.id,
    }).select("id").single();
    if (rErr) console.error("boletos_plano insert falhou:", rErr.message, intent.id, subscriptionId, primeira?.id);

    return j({
      ok: true,
      id: row?.id ?? null,
      intent_id: intent.id,
      valor_cents: valor,
      valor_cheio_cents: cheio,
      desconto_percent: usaOferta ? pct : null,
      desconto_meses: descontoMeses,
      vencimento,
      email,
      link_fatura: primeira?.invoiceUrl ?? null,
      link_boleto: primeira?.bankSlipUrl ?? null,
    });
  }

  // -------------------------------------------------------------------------
  // cancelar
  // -------------------------------------------------------------------------
  if (action === "cancelar") {
    const id = String(b.id ?? "");
    const motivo = String(b.motivo ?? "").trim();
    if (!motivo) return j({ error: "motivo_obrigatorio" }, 400);

    const { data: r } = await db.from("boletos_plano")
      .select("*, signup_intents(status)").eq("id", id).maybeSingle();
    if (!r) return j({ error: "nao_encontrado" }, 404);
    if (r.status !== "ativo") return j({ error: "ja_cancelado" }, 409);
    const pago = r.signup_intents?.status === "provisioned";

    let fimDoPago: string | null = null;
    if (r.asaas_subscription_id) {
      // Ultima mensalidade paga: a conta segue liberada ate o fim do mes que ela cobre.
      if (pago) {
        const ps = await asaas("GET", `/payments?subscription=${encodeURIComponent(r.asaas_subscription_id)}&limit=24`);
        if (!ps.ok) return j({ error: "asaas_error", detail: erroAsaas(ps) }, 502);
        const pagas = (ps.body?.data ?? []).filter((p: any) => PAGO.includes(p.status) && p.dueDate)
          .map((p: any) => String(p.dueDate)).sort();
        if (pagas.length) fimDoPago = somarUmMes(pagas[pagas.length - 1]);
      }
      const d = await asaas("DELETE", `/subscriptions/${encodeURIComponent(r.asaas_subscription_id)}`);
      if (!d.ok && d.status !== 404) return j({ error: "asaas_error", detail: erroAsaas(d) }, 502);
    } else if (r.asaas_payment_id) {
      const g = await asaas("GET", `/payments/${encodeURIComponent(r.asaas_payment_id)}`);
      if (g.ok && PAGO.includes(g.body?.status)) return j({ error: "boleto_pago" }, 409);
      if (!g.ok && g.status !== 404) return j({ error: "asaas_error", detail: erroAsaas(g) }, 502);
      if (g.ok && !g.body?.deleted) {
        const d = await asaas("DELETE", `/payments/${encodeURIComponent(r.asaas_payment_id)}`);
        if (!d.ok && d.status !== 404) return j({ error: "asaas_error", detail: erroAsaas(d) }, 502);
      }
    }

    // Janela de desconto desta contratacao para de contar.
    await db.from("promo_subscription_windows").update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("signup_intent_id", r.signup_intent_id).in("status", ["pending_link", "active"]);

    if (!pago) {
      await db.from("signup_intents").update({
        status: "failed", failure_reason: `boleto cancelado: ${motivo}`, updated_at: new Date().toISOString(),
      }).eq("id", r.signup_intent_id).eq("status", "pending");
    } else if (r.ciclo === "monthly") {
      // Mensal nao vence sozinho (plan_expires_at null). Sem assinatura, ninguem mais
      // cobra: o cron bloqueia quando acabar o mes ja pago.
      const vence = fimDoPago ? `${fimDoPago}T23:59:59-03:00` : new Date().toISOString();
      const { error } = await db.from("tenants")
        .update({ plan_expires_at: vence, updated_at: new Date().toISOString() })
        .eq("id", r.tenant_id).eq("asaas_subscription_id", r.asaas_subscription_id);
      if (error) console.error("vencimento apos cancelar falhou:", error.message);
    }

    await db.from("boletos_plano").update({
      status: "cancelado", cancelado_por: user.id, cancelado_em: new Date().toISOString(),
      motivo_cancelamento: motivo,
    }).eq("id", r.id);

    return j({ ok: true, libera_ate: pago && r.ciclo === "monthly" ? fimDoPago : null });
  }

  return j({ error: "acao_invalida" }, 400);
});
