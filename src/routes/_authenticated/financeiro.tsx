import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlanPickerDialog } from "@/components/plan-picker-dialog";
import { AplicarCupomDialog } from "@/components/aplicar-cupom-dialog";
import { ConviteGrupoWhatsapp, jaEntrouNoGrupo } from "@/components/convite-grupo-whatsapp";
import { AcessoRestrito } from "@/components/acesso-restrito";
import { SecaoCupons } from "@/components/secao-cupons";
import { PagamentosPorFora } from "@/components/pagamentos-por-fora";
import { BoletosPlano } from "@/components/boletos-plano";
import { StatCard } from "@/components/stat-card";
import type { KpiInfo } from "@/components/kpi-info";
import { useJaContratou } from "@/hooks/use-ja-contratou";
import { useMe } from "@/hooks/use-me";
import { aplicarDesconto, percentualDaOferta, useOfertaLancamento } from "@/lib/oferta-lancamento";
import { devePagar as devePagarConta, ehPagante, isentaAgora } from "@/lib/pagante";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import {
  Activity,
  AlertTriangle,
  Coins,
  CreditCard,
  Loader2,
  ExternalLink,
  Clock,
  TicketPercent,
  Unlink,
  Users,
  Megaphone,
  Wallet,
} from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/financeiro")({
  head: () => ({
    meta: [{ title: "Financeiro — Acessofast" }, { name: "robots", content: "noindex" }],
  }),
  component: Financeiro,
});

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const emReais = (centavos: number) => brl.format(centavos / 100);

type CheckoutResult = { ok?: boolean; checkout_url?: string };

const AVISO_COMPRA_DE_CREDITOS =
  "Pagamento enviado. Os créditos entram no saldo assim que o pagamento for confirmado.";

// Rótulos do razão de crédito (enum credit_entry_type).
const ENTRY_LABEL: Record<string, string> = {
  purchase: "Compra",
  consume: "Consumo",
  refund: "Estorno",
  adjust: "Ajuste",
  expire: "Expiração",
};

async function mensagemDeErro(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const b = await error.context.json();
      return b?.detail ?? b?.error ?? error.message;
    } catch {
      return error.message;
    }
  }
  return (error as { message?: string })?.message ?? "Erro ao iniciar o pagamento";
}

function diasAte(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

// ---------------------------------------------------------------------------
// O que cada número quer dizer. Definição junto da conta que a produz — ver a
// nota em kpi-info.tsx.
//
// Esta tela tem DOIS conjuntos de indicadores com públicos diferentes: os da
// conta (plano, vencimento, uso, assentos), que o admin do tenant lê, e os da
// plataforma (receita, atraso, teste, créditos), que só o super admin vê. Os
// textos abaixo não se misturam de propósito.
// ---------------------------------------------------------------------------
const INFO: Record<string, KpiInfo> = {
  // --- da conta -----------------------------------------------------------
  plano: {
    oQue: "O plano contratado pela empresa e o preço mensal dele.",
    porQue:
      "É o que define assentos, simultaneidade e se o atendimento tem ou não o corte de 2 horas. Toda recusa no Conectar sai de um limite deste plano.",
    comoCalculamos:
      "tenants.plan_code; o preço é o que a empresa paga hoje (valor_contratado) ou, se ainda não contratou, o de plans com a oferta de lançamento, igual ao site",
    referencia: "Conta isenta aparece sem preço — cobrança desligada em tenants.billing_exempt.",
  },
  vencimento: {
    oQue: "Quantos dias faltam para o teste acabar, para a próxima renovação ou, se a conta ainda não contratou um plano, para o bloqueio.",
    porQue:
      "Passado o prazo sem pagamento a conta entra em cobrança e depois é bloqueada — os técnicos param de conectar. É o cartão que dá tempo de agir antes disso.",
    comoCalculamos: "tenants.plan_expires_at − hoje",
  },
  atendimentos: {
    oQue: "Atendimentos da empresa nos últimos 30 dias, e quantos técnicos os fizeram.",
    porQue:
      "É o uso real contra o que se paga. Uso muito abaixo do plano é dinheiro parado; muito acima costuma vir com técnico esbarrando em limite.",
    comoCalculamos: "atendimentos da conta com started_at nos últimos 30 dias",
    referencia:
      "Janela fixa de 30 dias, e não “o ciclo”: o ciclo tem fim gravado mas não tem início, e há plano anual — deduzir o começo daria número errado justo para quem paga mais.",
  },
  assentos: {
    oQue: "Usuários ativos da conta sobre o limite de assentos do plano.",
    porQue:
      "Cheio, o próximo convite falha. É o limite que mais pega gente de surpresa, porque só aparece na hora de adicionar alguém.",
    comoCalculamos: "profiles ativos da conta (sem super admin) ÷ tenants.seat_limit",
  },
  // --- da plataforma ------------------------------------------------------
  receita: {
    oQue: "Soma mensal do que as contas pagantes pagam hoje.",
    porQue:
      "É a receita recorrente contratada — a base sobre a qual todo o resto se compara. Não é caixa: é o que está assinado.",
    comoCalculamos:
      "valor da última contratação paga de cada conta (com a oferta de lançamento ou o cupom que entrou nela): mensal pela mensalidade atual, anual pelo total do ano ÷ 12. Entram as contas ativas em plano, sem teste, sem isenção vigente, com assinatura no Asaas (mensal) ou com o ano pago ainda valendo (anual)",
    referencia:
      "Receita CONTRATADA, não recebida. O que está em atraso continua somando aqui e aparece de novo no cartão ao lado. Plano pago que ninguém está cobrando não entra — vai para o cartão Sem cobrança.",
  },
  pago30: {
    oQue: "O que os clientes pagaram nos últimos 30 dias, pelo Asaas ou por fora do checkout: planos e créditos.",
    porQue:
      "É o dinheiro que de fato saiu do bolso do cliente, ao contrário da receita contratada, que é o que está assinado. No cartão parcelado o cliente paga tudo na compra, mas cada parcela só cai na conta no mês dela: por isso o que ainda vai cair aparece embaixo.",
    comoCalculamos:
      "soma do valor das cobranças pagas (confirmadas ou recebidas no Asaas) e dos pagamentos registrados por fora sem cobrança no Asaas, com data de pagamento nos últimos 30 dias; o que ainda vai cair é o valor líquido das pagas com data de crédito depois de hoje",
    referencia:
      "Só entram as cobranças ligadas a uma conta do AcessoFast. A conta do Asaas também recebe pagamentos de outros produtos, e esses ficam de fora.",
  },
  semCobranca: {
    oQue: "Contas em plano pago que ninguém está cobrando.",
    porQue:
      "Plano trocado pela coluna Plano em Empresas não cria cobrança, e conta que perdeu a isenção fica aqui até contratar. Ou a conta contrata, ou vira isenta, ou alguém cria a cobrança no Asaas.",
    comoCalculamos:
      "contas ativas em plano, sem teste e sem isenção vigente, sem assinatura no Asaas e sem plano anual pago valendo; o valor é o preço de hoje do plano, com a oferta de lançamento, igual ao site",
    referencia: "Plano sob medida (Enterprise) não tem preço de tabela e soma zero, mas conta na quantidade.",
  },
  emAtraso: {
    oQue: "Receita mensal das contas com pagamento pendente.",
    porQue:
      "É o pedaço da receita contratada que pode não entrar. Estas contas caminham para bloqueio, e bloqueio para o trabalho dos técnicos delas.",
    comoCalculamos:
      "soma do valor mensal das contas com cobrança vencida (billing_status = past_due ou past_due_since preenchido)",
  },
  emTeste: {
    oQue: "Contas usando o período de teste grátis agora.",
    porQue:
      "É o funil de conversão do mês. Cada uma tem data para acabar — e cada uma que acaba sem virar plano é aquisição perdida depois do trabalho já feito.",
    comoCalculamos: "contas ativas com is_trial = true",
  },
  creditosVendidos: {
    oQue: "Valor dos pacotes de crédito comprados nos últimos 30 dias.",
    porQue:
      "É a receita que não é recorrente. Compra de crédito subindo em conta sem plano costuma ser sinal de que o plano ia servir melhor — e de que a conversa comercial vale a pena.",
    comoCalculamos: "soma do preço dos pacotes lançados nos últimos 30 dias",
  },
};

function Financeiro() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [comprando, setComprando] = useState<string | null>(null);

  const { data: me } = useMe();

  const isSuper = me?.role === "super_admin";
  const isAdmin = me?.role === "admin";
  const isTech = me?.role === "tech";
  const tenantId = me?.tenant_id ?? null;

  // Volta do checkout do Asaas. O crédito é lançado pelo webhook, segundos depois
  // do pagamento (Pix pode levar um pouco mais): recarrega saldo e histórico
  // algumas vezes em vez de deixar a tela mostrando o número antigo.
  // Na mesma volta, quem ainda não entrou no grupo do WhatsApp recebe o convite;
  // o aviso do pagamento vai dentro dele, para não abrir duas mensagens juntas.
  const qc = useQueryClient();
  const [conviteGrupo, setConviteGrupo] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("compra") !== "ok") return;
    url.searchParams.delete("compra");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (jaEntrouNoGrupo()) {
      toast.success(AVISO_COMPRA_DE_CREDITOS);
    } else {
      setConviteGrupo(true);
    }
    const timers = [4000, 12000, 30000, 60000].map((ms) =>
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["financeiro-saldo"] });
        qc.invalidateQueries({ queryKey: ["financeiro-historico"] });
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [qc]);

  const { data: tenant } = useQuery({
    queryKey: ["financeiro-tenant", tenantId],
    enabled: !!tenantId && !isSuper && !isTech,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select(
          "billing_mode, billing_status, plan_code, plan_expires_at, is_trial, billing_invoice_url, billing_exempt, past_due_since, seat_limit, max_concurrent_per_tech, asaas_customer_id",
        )
        .eq("id", tenantId as string)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: plano } = useQuery({
    queryKey: ["financeiro-plano", tenant?.plan_code],
    enabled: !!tenant?.plan_code,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("name, price_month_cents, max_concurrent_per_tech")
        .eq("code", tenant!.plan_code as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const planName = plano?.name ?? null;

  // Quanto a empresa paga de verdade. O preço de tabela de `plans` não serve: quem
  // contratou com a oferta de lançamento ou com cupom paga menos, por um tempo.
  const { data: contratado } = useQuery({
    queryKey: ["valor-contratado", tenantId],
    enabled: !!tenantId && isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("valor_contratado");
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) ?? null;
    },
  });
  const { data: oferta } = useOfertaLancamento(isAdmin);
  const { data: jaContratou } = useJaContratou(tenantId);

  /**
   * Atendimentos dos últimos 30 dias — deliberadamente NÃO "do ciclo".
   *
   * O ciclo de cobrança tem fim (`plan_expires_at`) mas não tem início gravado,
   * e existe plano anual (`plans.price_year_cents`), então deduzir o começo
   * subtraindo um mês daria número errado justamente para quem paga mais. 30
   * dias é uma janela que o rótulo consegue descrever sem mentir.
   */
  const { data: uso } = useQuery({
    queryKey: ["financeiro-uso-30d", tenantId],
    enabled: !!tenantId && !isSuper && !isTech,
    queryFn: async () => {
      const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("atendimentos")
        .select("id, technician_id")
        .eq("tenant_id", tenantId as string)
        .gte("started_at", desde);
      if (error) throw error;
      const linhas = data ?? [];
      return {
        atendimentos: linhas.length,
        tecnicos: new Set(linhas.map((a) => a.technician_id).filter(Boolean)).size,
      };
    },
  });

  const { data: activeUsers } = useQuery({
    queryKey: ["financeiro-active-users", tenantId],
    enabled: !!tenantId && !isSuper && !isTech,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId as string)
        .eq("is_active", true)
        .neq("role", "super_admin");
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { data: saldo } = useQuery({
    queryKey: ["financeiro-saldo", tenantId],
    enabled: !!tenantId && !isSuper && !isTech,
    refetchInterval: 20000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_ledger")
        .select("credits")
        .eq("tenant_id", tenantId as string);
      if (error) throw error;
      return (data ?? []).reduce((sum, r) => sum + (r.credits ?? 0), 0);
    },
  });

  const { data: historico, isLoading: histLoading } = useQuery({
    queryKey: ["financeiro-historico", tenantId],
    enabled: !!tenantId && !isSuper && !isTech,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_ledger")
        .select("id, created_at, entry_type, credits, note")
        .eq("tenant_id", tenantId as string)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: pacotes } = useQuery({
    queryKey: ["financeiro-pacotes"],
    enabled: !isSuper && !isTech,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_packages")
        .select("code, credits, price_cents")
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function comprar(code: string) {
    setComprando(code);
    try {
      const { data, error } = await supabase.functions.invoke<CheckoutResult>(
        "create-credit-checkout",
        { body: { package_code: code } },
      );
      if (error) throw error;
      const url = data?.checkout_url;
      if (!url) throw new Error("resposta sem checkout_url");
      window.location.href = url;
    } catch (err) {
      toast.error(await mensagemDeErro(err));
      setComprando(null);
    }
  }

  // Técnico não decide compra nem assinatura, e o saldo da conta não muda o que
  // ele faz no dia. A tela só servia para ele descobrir quanto a empresa gasta.
  if (isTech) {
    return (
      <AcessoRestrito
        titulo="Financeiro"
        motivo="Plano, faturas e créditos são da administração da conta."
        onde="Se um atendimento foi barrado por falta de saldo ou por limite do plano, fale com o administrador da sua empresa."
      />
    );
  }

  if (isSuper) return <FinanceiroPlataforma />;

  const mode = tenant?.billing_mode;
  const isPlan = mode === "plan";
  const isIndividual = mode === "free" || mode === "credits";
  const isTrial = !!tenant?.is_trial;
  const dias = tenant?.plan_expires_at ? diasAte(tenant.plan_expires_at) : null;
  // Conta que usava o AcessoFast sem cobrança e ganhou prazo para contratar:
  // tem data de fim, mas nunca pagou (Pix por fora da plataforma conta como pago,
  // mesmo sem cliente no Asaas). A data é a do bloqueio, não a de uma renovação
  // (mesma regra da faixa do topo, em billing-banner).
  const prazoContratar =
    isPlan &&
    !isTrial &&
    !tenant?.billing_exempt &&
    !!tenant?.plan_expires_at &&
    !tenant?.asaas_customer_id &&
    jaContratou === false;
  const reason: "assinar" | "renovar" =
    isPlan && !isTrial && !prazoContratar ? "renovar" : "assinar";
  const rotuloPrazo = isTrial ? "Teste termina" : prazoContratar ? "Bloqueio em" : null;

  /**
   * Ocupação de assentos. O override do tenant (`seat_limit`) manda sobre o
   * padrão do plano — é o valor que a RPC assign_plan gravou e o que o backend
   * usa para recusar convite, então é o único que pode aparecer aqui.
   */
  const assentos = tenant?.seat_limit ?? null;
  const usados = activeUsers ?? 0;
  const pctAssentos = assentos && assentos > 0 ? Math.round((usados / assentos) * 100) : null;
  const assentosApertados = pctAssentos !== null && pctAssentos >= 90;
  const vencendo = dias !== null && (dias <= 5 || prazoContratar);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Financeiro</h1>
        <p className="text-sm text-muted-foreground">
          {isPlan
            ? "Assinatura e faturas da sua empresa."
            : "Créditos e faturas da sua conta."}
        </p>
      </div>

      {/* Antes desta faixa a tela de plano trazia três dados soltos — situação,
          vencimento e link da fatura. Nenhum deles responde o que o admin
          realmente pergunta: quanto a empresa usou e se os assentos apertam. */}
      {isPlan && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Plano"
            info={INFO.plano}
            value={planName ?? tenant?.plan_code ?? "—"}
            icon={CreditCard}
            hint={
              tenant?.billing_exempt
                ? "Conta isenta de cobrança"
                : contratado
                  ? contratado.billing_cycle === "annual"
                    ? `${emReais(contratado.valor_cents / 12)} por mês no plano anual`
                    : `${emReais(contratado.valor_cents)} por mês${
                        contratado.cobrancas_com_desconto
                          ? ` · com desconto por mais ${contratado.cobrancas_com_desconto} ${contratado.cobrancas_com_desconto === 1 ? "cobrança" : "cobranças"}`
                          : ""
                      }`
                  : plano?.price_month_cents
                    ? percentualDaOferta(oferta) !== null
                      ? `${emReais(aplicarDesconto(plano.price_month_cents, percentualDaOferta(oferta)!))} por mês · preço de lançamento`
                      : `${emReais(plano.price_month_cents)} por mês`
                    : "Sob medida"
            }
            loading={!tenant}
            color="blue"
          />
          <StatCard
            title={rotuloPrazo ?? "Renova em"}
            info={INFO.vencimento}
            value={dias === null ? "—" : dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `${dias} dias`}
            icon={Clock}
            hint={
              tenant?.plan_expires_at
                ? new Date(tenant.plan_expires_at).toLocaleDateString("pt-BR")
                : "sem vencimento definido"
            }
            loading={!tenant}
            color={vencendo ? "amber" : "violet"}
          />
          <StatCard
            title="Atendimentos"
            info={INFO.atendimentos}
            value={uso?.atendimentos ?? 0}
            icon={Activity}
            hint={`${uso?.tecnicos ?? 0} técnico(s) ativo(s) · últimos 30 dias`}
            loading={!uso}
            color="cyan"
          />
          <StatCard
            title="Assentos"
            info={INFO.assentos}
            value={assentos ? `${usados}/${assentos}` : String(usados)}
            icon={Users}
            hint={
              pctAssentos === null ? "sem limite de assentos" : `${pctAssentos}% ocupados`
            }
            loading={!tenant}
            color={assentosApertados ? "amber" : "emerald"}
          />
        </div>
      )}

      {/* PLANO — só para contas em plano (assinatura). Plano é ilimitado: não compra crédito. */}
      {isPlan && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                Plano e assinatura
              </CardTitle>
              <CardDescription>
                {tenant?.billing_exempt
                  ? "Conta isenta de cobrança."
                  : prazoContratar
                    ? `Plano ${planName ?? tenant?.plan_code} · ainda não contratado`
                    : `Plano ${planName ?? tenant?.plan_code}${isTrial ? " · em teste grátis" : ""}`}
              </CardDescription>
            </div>
            {isAdmin && !tenant?.billing_exempt && (
              <Button size="sm" onClick={() => setPickerOpen(true)}>
                {prazoContratar ? "Contratar plano" : "Trocar plano"}
              </Button>
            )}
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
            <div className="flex flex-col">
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Situação
              </span>
              <BillingStatusBadge status={tenant?.billing_status} isTrial={isTrial} />
            </div>
            {tenant?.plan_expires_at && (
              <div className="flex flex-col">
                <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {rotuloPrazo ?? "Vence"}
                </span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  {new Date(tenant.plan_expires_at).toLocaleDateString("pt-BR")}
                  {dias !== null && (
                    <span className="text-muted-foreground">
                      ({dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `${dias} dias`})
                    </span>
                  )}
                </span>
              </div>
            )}
            <div className="flex flex-col">
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Acessos simultâneos
              </span>
              <span className="tabular-nums">
                {tenant?.max_concurrent_per_tech ?? plano?.max_concurrent_per_tech ?? "sem limite"}
                <span className="text-muted-foreground"> por técnico</span>
              </span>
            </div>
            {tenant?.billing_invoice_url && (
              <a
                href={tenant.billing_invoice_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ver fatura atual
              </a>
            )}
          </CardContent>

          {/* A barra existe para o admin perceber o limite ANTES de convidar
              alguém e levar a recusa — o backend recusa no ato, sem negociar. */}
          {pctAssentos !== null && (
            <CardContent className="pt-0">
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Ocupação de assentos
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {usados} de {assentos}
                </span>
              </div>
              <Progress
                value={Math.min(100, pctAssentos)}
                className={assentosApertados ? "bg-warning/20 [&>div]:bg-warning" : undefined}
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {assentos! - usados <= 0
                  ? "Sem assento livre. Convites acima do limite são recusados no ato."
                  : `${assentos! - usados} assento(s) livre(s). Convites acima do limite são recusados no ato.`}
              </p>
            </CardContent>
          )}
        </Card>
      )}

      {/* PLANO GRATUITO — o que ele inclui e o que ele mostra.
          Escrito enquanto nao havia usuario free real: e a unica janela em que
          essas condicoes podem ser adotadas sem mudar o combinado de quem ja
          entrou. As promessas aqui sao as mesmas do §1 da politica, e nao sao
          decorativas — cada uma tem contraparte no codigo (rotulo obrigatorio no
          slot, teto em ad_policy, o slot so montando fora de sessao ativa).
          Ver ANUNCIOS-POLITICA-CONTEUDO.md. */}
      {mode === "free" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary" />
              Plano gratuito
            </CardTitle>
            <CardDescription>
              5 acessos por dia, cada um com limite de 2 horas. Com crédito, o atendimento não tem
              esse corte.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              O plano gratuito <strong className="text-foreground">exibe anúncio</strong>. É o que
              sustenta ele ser gratuito. Estes são os limites que assumimos:
            </p>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>· Todo anúncio é identificado — publicidade de terceiro nunca se passa por
                recomendação nossa.</li>
              <li>· Nunca durante um atendimento em andamento.</li>
              <li>· Nunca em tela cheia e nunca bloqueando o que você está fazendo.</li>
              <li>· Há um teto diário de quantos você vê.</li>
              <li>· Nada é baixado ou executado: é imagem e texto dentro do painel.</li>
            </ul>
            <p className="text-xs text-muted-foreground">
              O anunciante não recebe seu nome, o da sua empresa, nem a lista das suas máquinas —
              só a contagem de exibições e cliques. Se alguma dessas condições mudar, avisamos
              antes de valer.
            </p>
          </CardContent>
        </Card>
      )}

      {/* CRÉDITOS — só para conta individual (free/credits). Plano não usa crédito. */}
      {isIndividual && (
        <>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Coins className="h-4 w-4 text-primary" />
                  Créditos
                </CardTitle>
                <CardDescription>
                  Cada crédito cobre 1 atendimento por dispositivo (janela de 3h).
                </CardDescription>
              </div>
              <div className="text-right">
                <p className="text-2xl font-semibold tabular-nums leading-none">{saldo ?? 0}</p>
                <p className="text-[11px] text-muted-foreground">disponíveis</p>
              </div>
            </CardHeader>
            <CardContent>
              {!pacotes || pacotes.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum pacote de crédito disponível no momento.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {pacotes.map((p) => (
                    <div
                      key={p.code}
                      className="flex flex-col gap-2 rounded-md border border-border/60 p-4"
                    >
                      <p className="text-xl font-semibold tabular-nums">
                        {p.credits}
                        <span className="text-sm font-normal text-muted-foreground"> créditos</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {emReais(p.price_cents)}
                        <span className="text-xs"> · {emReais(p.price_cents / p.credits)}/cr</span>
                      </p>
                      <Button
                        size="sm"
                        className="mt-auto"
                        disabled={!isAdmin || comprando !== null}
                        onClick={() => void comprar(p.code)}
                        title={isAdmin ? undefined : "Apenas administradores podem comprar créditos"}
                      >
                        {comprando === p.code && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Comprar
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {!isAdmin && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Apenas administradores da conta podem comprar créditos.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Histórico de créditos</CardTitle>
              <CardDescription>Compras, consumos e estornos.</CardDescription>
            </CardHeader>
            <CardContent>
              {histLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : !historico || historico.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum lançamento ainda.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right">Créditos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historico.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {new Date(h.created_at).toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {ENTRY_LABEL[h.entry_type] ?? h.entry_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{h.note ?? "—"}</TableCell>
                        <TableCell
                          className={
                            "text-right font-medium tabular-nums " +
                            (h.credits >= 0 ? "text-success" : "text-muted-foreground")
                          }
                        >
                          {h.credits >= 0 ? `+${h.credits}` : h.credits}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Upsell discreto: individual PODE migrar p/ um plano (uso ilimitado). */}
          {isAdmin && (
            <p className="text-xs text-muted-foreground">
              Faz muitos atendimentos por mês?{" "}
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="font-medium text-primary hover:underline"
              >
                Conheça os planos com uso ilimitado.
              </button>
            </p>
          )}
        </>
      )}

      {/* CUPOM — o código que o comercial passou. Fica depois de plano/créditos
          porque é acessório: quase toda visita a esta tela é para ver saldo ou
          fatura, não para digitar cupom. */}
      {isAdmin && tenantId && <CartaoCupom tenantId={tenantId} />}

      <PlanPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        currentPlanCode={tenant?.plan_code}
        activeUsers={activeUsers ?? 0}
        reason={reason}
        tenantId={tenantId}
      />

      <ConviteGrupoWhatsapp
        open={conviteGrupo}
        onOpenChange={setConviteGrupo}
        aviso={AVISO_COMPRA_DE_CREDITOS}
      />
    </div>
  );
}

/**
 * Cupom da conta: onde a empresa digita o código que recebeu.
 *
 * Dois estados. Sem nada reservado, é só o botão. Com um desconto reservado, a
 * conta precisa saber que ele existe e QUANDO entra — senão a pessoa aplica o
 * cupom, olha a fatura de hoje, não vê desconto nenhum e abre suporte. Dias
 * extras não aparecem aqui: eles já entraram na data de vencimento lá em cima.
 */
function CartaoCupom({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [aberto, setAberto] = useState(false);

  const { data: reservado } = useQuery({
    queryKey: ["cupom-reservado", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tenant_pending_promo", {
        p_tenant_id: tenantId,
      });
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) ?? null;
    },
  });

  const remover = useMutation({
    mutationFn: async (redemptionId: string) => {
      const { data, error } = await supabase.rpc("cancel_pending_promo", {
        p_redemption_id: redemptionId,
      });
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) ?? null;
    },
    onSuccess: (r) => {
      if (!r?.ok) {
        toast.error(
          r?.reason === "checkout_open"
            ? "Há um checkout aberto com este cupom. Conclua ou aguarde a expiração do link para remover."
            : r?.reason === "already_used"
              ? "Este cupom já foi usado numa cobrança."
              : "Não foi possível remover o cupom.",
        );
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["cupom-reservado", tenantId] });
      toast.success("Cupom removido. O código volta a ficar disponível.");
    },
    onError: () => toast.error("Não foi possível remover o cupom."),
  });

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <TicketPercent className="h-4 w-4 text-primary" />
              Cupom
            </CardTitle>
            <CardDescription>
              Recebeu um código promocional? Aplique aqui na sua conta.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
            Aplicar cupom
          </Button>
        </CardHeader>
        {reservado && (
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="font-mono">
                {reservado.code}
              </Badge>
              <span>
                <strong>{reservado.discount_percent}% de desconto</strong>{" "}
                {reservado.discount_months === null
                  ? "em todas as cobranças"
                  : `nas primeiras ${reservado.discount_months} cobranças`}{" "}
                <span className="text-muted-foreground">
                  — entra na próxima contratação ou renovação feita aqui.
                </span>
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              disabled={remover.isPending}
              onClick={() => remover.mutate(reservado.redemption_id)}
            >
              {remover.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remover
            </Button>
          </CardContent>
        )}
      </Card>

      <AplicarCupomDialog open={aberto} onOpenChange={setAberto} tenantId={tenantId} />
    </>
  );
}

function BillingStatusBadge({
  status,
  isTrial,
}: {
  status: string | null | undefined;
  isTrial: boolean;
}) {
  if (isTrial) {
    return (
      <Badge className="gap-1.5 bg-primary/10 text-primary border-primary/30 hover:bg-primary/10 w-fit">
        Em teste grátis
      </Badge>
    );
  }
  if (status === "active") {
    return (
      <Badge className="gap-1.5 bg-success/15 text-success border-success/30 hover:bg-success/15 w-fit">
        Ativo
      </Badge>
    );
  }
  if (status === "past_due") {
    return (
      <Badge className="gap-1.5 bg-warning/15 text-warning border-warning/30 hover:bg-warning/15 w-fit">
        Pagamento pendente
      </Badge>
    );
  }
  if (status === "suspended") {
    return (
      <Badge className="gap-1.5 bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/15 w-fit">
        Suspenso
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="w-fit text-muted-foreground">
      {status ?? "—"}
    </Badge>
  );
}

/**
 * Financeiro na visão de quem opera a plataforma.
 *
 * Antes esta rota devolvia uma frase ("selecione uma empresa") e nada mais — o
 * super_admin não tinha onde ver quanto a operação inteira arrecada. Os dados
 * para responder isso já existiam, espalhados entre `tenants`, `plans` e o
 * razão de créditos.
 *
 * Sobre os números: o que a tela chama de RECEITA CONTRATADA é a soma do preço
 * mensal dos planos das contas ativas — é o que foi contratado, não o que foi
 * recebido. Chamar isso de faturamento seria mentira no instante em que alguém
 * deixasse de pagar, e por isso as contas em atraso aparecem separadas em vez de
 * somadas. O que foi pago de fato vem de outra fonte: os avisos de pagamento do
 * Asaas (pagamentos_plataforma), no cartão Pago em 30 dias e na aba Pagamentos.
 *
 * Só entra na receita a conta que tem assinatura no Asaas. Trocar o plano pela
 * coluna Plano em Empresas (RPC assign_plan) liga billing_mode = plan mas não
 * cria cobrança nenhuma — contar essas contas fez o painel mostrar R$ 299 de
 * receita com o Asaas zerado. Elas ficam no cartão Sem cobrança.
 *
 * Exceção (23/10/2026): o plano ANUAL é cobrança única no Asaas e não cria
 * assinatura. Ele conta como pagante enquanto o ano pago vale (plan_expires_at).
 * E o valor de cada pagante é o que ele paga de verdade (valores_contratados_
 * plataforma: oferta de lançamento, cupom, anual ÷ 12), não o preço de tabela.
 */
function FinanceiroPlataforma() {
  const { data: empresas, isLoading } = useQuery({
    queryKey: ["financeiro-plataforma-tenants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select(
          "id, name, billing_mode, billing_status, plan_code, plan_expires_at, is_trial, billing_exempt, billing_exempt_until, asaas_subscription_id, past_due_since, is_active",
        )
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: planos } = useQuery({
    queryKey: ["financeiro-plataforma-planos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans").select("code, name, price_month_cents");
      if (error) throw error;
      return data ?? [];
    },
  });

  /** Compras de crédito nos últimos 30 dias, direto do razão. */
  const { data: creditos } = useQuery({
    queryKey: ["financeiro-plataforma-creditos"],
    queryFn: async () => {
      const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("credit_ledger")
        .select("credits, package_code")
        .eq("entry_type", "purchase")
        .gte("created_at", desde);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: pacotes } = useQuery({
    queryKey: ["financeiro-plataforma-pacotes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("credit_packages").select("code, price_cents");
      if (error) throw error;
      return data ?? [];
    },
  });

  /** O que cada conta contratou e paga hoje (última contratação paga). */
  const { data: contratados } = useQuery({
    queryKey: ["financeiro-plataforma-contratados"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("valores_contratados_plataforma");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: oferta } = useOfertaLancamento();

  /**
   * Cada cobrança do Asaas ligada a uma conta do AcessoFast: valor, parcela,
   * forma e quando cai na conta. É daqui que sai "quanto pagou e em quantas
   * vezes" — o valor contratado sozinho não diz como o cliente pagou.
   */
  const { data: pagamentos, isLoading: carregandoPagamentos } = useQuery({
    queryKey: ["financeiro-plataforma-pagamentos"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pagamentos_plataforma");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Preço de hoje para quem ainda não paga: tabela com a oferta de lançamento,
  // o mesmo que o site mostra e que a conta pagaria se contratasse agora.
  const pctOferta = percentualDaOferta(oferta);
  const precoPorPlano = new Map(
    (planos ?? []).map((p) => {
      const tabela = p.price_month_cents ?? 0;
      return [
        p.code,
        pctOferta !== null && tabela > 0 ? aplicarDesconto(tabela, pctOferta) : tabela,
      ];
    }),
  );
  const nomePorPlano = new Map((planos ?? []).map((p) => [p.code, p.name]));
  const precoPorPacote = new Map((pacotes ?? []).map((p) => [p.code, p.price_cents]));
  const contratadoPorConta = new Map((contratados ?? []).map((c) => [c.tenant_id, c]));

  const ativas = (empresas ?? []).filter((t) => t.is_active);

  // A regra de quem paga mora em lib/pagante: o filtro Pagantes de Empresas
  // usa a mesma, e os dois números precisam bater.
  const agora = Date.now();
  const isenta = (t: (typeof ativas)[number]) => isentaAgora(t, agora);
  const devePagar = (t: (typeof ativas)[number]) => devePagarConta(t, agora);
  const pagante = (t: (typeof ativas)[number]) =>
    ehPagante(t, contratadoPorConta.get(t.id)?.billing_cycle, agora);

  /**
   * Valor por mês de uma conta: o que ela paga de verdade, se já contratou (anual
   * dividido por 12); senão, o preço de hoje do plano.
   */
  const valorMes = (t: (typeof ativas)[number]) => {
    const c = contratadoPorConta.get(t.id);
    if (c) return c.billing_cycle === "annual" ? c.valor_cents / 12 : c.valor_cents;
    return precoPorPlano.get(t.plan_code ?? "") ?? 0;
  };

  const pagantes = ativas.filter(pagante);
  const receitaMes = pagantes.reduce((s, t) => s + valorMes(t), 0);

  /** Plano pago que ninguém está cobrando. */
  const semCobranca = ativas.filter((t) => devePagar(t) && !pagante(t));
  const valorSemCobranca = semCobranca.reduce((s, t) => s + valorMes(t), 0);

  // billing_status é texto: active | past_due | suspended (ver suspend_overdue_tenants).
  const emAtraso = ativas.filter((t) => t.billing_status === "past_due" || !!t.past_due_since);
  const receitaEmRisco = emAtraso.reduce((s, t) => s + valorMes(t), 0);

  const emTeste = ativas.filter((t) => t.is_trial).length;

  const creditosVendidos = (creditos ?? []).reduce(
    (s, c) => s + (precoPorPacote.get(c.package_code ?? "") ?? 0),
    0,
  );

  const nomePorConta = new Map((empresas ?? []).map((t) => [t.id, t.name]));
  const pagos = (pagamentos ?? []).filter(foiPago);

  /** Pagamentos de plano já pagos, por conta, do mais recente para o mais antigo. */
  const planoPagoPorConta = new Map<string, Pagamento[]>();
  for (const p of pagos) {
    if (p.origem !== "plano") continue;
    planoPagoPorConta.set(p.tenant_id, [...(planoPagoPorConta.get(p.tenant_id) ?? []), p]);
  }

  const hoje = diaIso(agora);
  const desde30 = diaIso(agora - 30 * 86_400_000);
  const pagos30 = pagos.filter((p) => !!p.pago_em && p.pago_em >= desde30);
  const valorPago30 = pagos30.reduce((s, p) => s + (p.valor_cents ?? 0), 0);
  // Cartão parcelado é confirmado inteiro na compra, mas cada parcela cai na
  // conta num mês: o que já foi pago não é o que já entrou.
  const aCair = pagos
    .filter((p) => !!p.credito_em && p.credito_em > hoje)
    .reduce((s, p) => s + (p.liquido_cents ?? 0), 0);
  const totalPago = pagos.reduce((s, p) => s + (p.valor_cents ?? 0), 0);
  const totalLiquido = pagos.reduce((s, p) => s + (p.liquido_cents ?? 0), 0);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Financeiro</h1>
        <p className="text-sm text-muted-foreground">
          Receita, inadimplência e alavancas comerciais da plataforma inteira.
        </p>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Receita contratada"
          info={INFO.receita}
          value={emReais(receitaMes)}
          icon={CreditCard}
          hint={`${pagantes.length} conta(s) pagante(s) · por mês`}
          loading={isLoading}
          color="emerald"
        />
        <StatCard
          title="Pago em 30 dias"
          info={INFO.pago30}
          value={emReais(valorPago30)}
          icon={Wallet}
          hint={
            aCair > 0
              ? `${pagos30.length} pagamento(s) · ${emReais(aCair)} ainda a cair na conta`
              : `${pagos30.length} pagamento(s)`
          }
          loading={carregandoPagamentos}
          color="cyan"
        />
        <StatCard
          title="Em atraso"
          info={INFO.emAtraso}
          value={emReais(receitaEmRisco)}
          icon={AlertTriangle}
          hint={`${emAtraso.length} conta(s) com pagamento pendente`}
          loading={isLoading}
          color="amber"
        />
        <StatCard
          title="Sem cobrança"
          info={INFO.semCobranca}
          value={emReais(valorSemCobranca)}
          icon={Unlink}
          hint={`${semCobranca.length} conta(s) em plano pago sem cobrança ativa`}
          loading={isLoading}
          color="amber"
        />
        <StatCard
          title="Em teste"
          info={INFO.emTeste}
          value={emTeste}
          icon={Clock}
          hint="Contas em teste grátis agora"
          loading={isLoading}
          color="violet"
        />
        <StatCard
          title="Créditos vendidos"
          info={INFO.creditosVendidos}
          value={emReais(creditosVendidos)}
          icon={Coins}
          hint="Compras lançadas nos últimos 30 dias"
          loading={isLoading}
          color="lime"
        />
      </div>

      <Tabs defaultValue="contas">
        <TabsList>
          <TabsTrigger value="contas">Contas</TabsTrigger>
          <TabsTrigger value="pagamentos">Pagamentos</TabsTrigger>
          <TabsTrigger value="por-fora">Pagamentos por fora</TabsTrigger>
          <TabsTrigger value="boletos">Boletos</TabsTrigger>
          <TabsTrigger value="cupons">Cupons</TabsTrigger>
        </TabsList>

        <TabsContent value="contas" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cobrança por conta</CardTitle>
              <CardDescription>
                {empresas ? `${ativas.length} conta(s) ativa(s)` : "Carregando…"} · para trocar o
                plano de uma conta, use a coluna Plano em Empresas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border border-border/60 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Conta</TableHead>
                      <TableHead>Plano</TableHead>
                      <TableHead>Cobrança</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Vence</TableHead>
                      <TableHead>Contrato</TableHead>
                      <TableHead className="text-right">Já pago</TableHead>
                      <TableHead className="text-right">Valor/mês</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading && (
                      <TableRow>
                        <TableCell colSpan={8}>
                          <Skeleton className="h-8 w-full" />
                        </TableCell>
                      </TableRow>
                    )}
                    {!isLoading && ativas.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground py-10">
                          Nenhuma conta ativa.
                        </TableCell>
                      </TableRow>
                    )}
                    {!isLoading &&
                      ativas.map((t) => {
                        const preco = valorMes(t);
                        const cobra = devePagar(t);
                        const semAsaas = cobra && !pagante(t);
                        const contrato = contratadoPorConta.get(t.id);
                        const pagosConta = planoPagoPorConta.get(t.id) ?? [];
                        return (
                          <TableRow key={t.id}>
                            <TableCell className="font-medium">{t.name}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {nomePorPlano.get(t.plan_code ?? "") ?? t.plan_code ?? "—"}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {isenta(t) ? "Isenta" : (MODO_COBRANCA[t.billing_mode] ?? t.billing_mode)}
                              {semAsaas && (
                                <Badge
                                  variant="outline"
                                  className="ml-2 border-viz-amber/40 text-viz-amber"
                                  title="Plano pago sem cobrança ativa no Asaas — ninguém está cobrando esta conta"
                                >
                                  sem cobrança
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <BillingStatusBadge status={t.billing_status} isTrial={t.is_trial} />
                            </TableCell>
                            <TableCell className="text-sm tabular-nums text-muted-foreground">
                              {t.plan_expires_at
                                ? new Date(t.plan_expires_at).toLocaleDateString("pt-BR")
                                : "—"}
                            </TableCell>
                            <TableCell className="text-sm">
                              {contrato ? (
                                <>
                                  <span className="block tabular-nums">
                                    {emReais(contrato.valor_cents)}
                                    <span className="text-muted-foreground">
                                      {contrato.billing_cycle === "annual"
                                        ? " por ano"
                                        : " por mês"}
                                    </span>
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {comoPaga(contrato.billing_cycle, pagosConta[0])}
                                  </span>
                                </>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {pagosConta.length > 0 ? (
                                <>
                                  <span className="block tabular-nums">
                                    {emReais(
                                      pagosConta.reduce((s, p) => s + (p.valor_cents ?? 0), 0),
                                    )}
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {resumoDoPago(pagosConta)}
                                  </span>
                                </>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {/* Isenta e em teste mostram traço, não zero: zero
                                  lê como "plano sem preço" e manda investigar um
                                  problema que não existe. */}
                              {cobra && preco ? emReais(preco) : "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pagamentos" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pagamentos</CardTitle>
              <CardDescription>
                {pagos.length > 0 &&
                  `${emReais(totalPago)} pagos · ${emReais(totalLiquido)} depois da taxa do Asaas${
                    aCair > 0 ? ` · ${emReais(aCair)} ainda a cair na conta` : ""
                  }. `}
                Cartão parcelado é aprovado inteiro na compra, e cada parcela cai na conta num mês.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border border-border/60 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pago em</TableHead>
                      <TableHead>Conta</TableHead>
                      <TableHead>Referente a</TableHead>
                      <TableHead>Forma</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead className="text-right" title="Valor menos a taxa do Asaas">
                        Líquido
                      </TableHead>
                      <TableHead>Cai na conta</TableHead>
                      <TableHead>Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {carregandoPagamentos && (
                      <TableRow>
                        <TableCell colSpan={8}>
                          <Skeleton className="h-8 w-full" />
                        </TableCell>
                      </TableRow>
                    )}
                    {!carregandoPagamentos && (pagamentos?.length ?? 0) === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground py-10">
                          Nenhum pagamento recebido ainda.
                        </TableCell>
                      </TableRow>
                    )}
                    {!carregandoPagamentos &&
                      pagamentos?.map((p) => {
                        const situacao = situacaoDoPagamento(p);
                        return (
                          <TableRow key={p.payment_id}>
                            <TableCell className="text-sm tabular-nums">
                              {p.pago_em ? (
                                diaBr(p.pago_em)
                              ) : p.vencimento ? (
                                <span className="text-muted-foreground">
                                  vence {diaBr(p.vencimento)}
                                </span>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell className="font-medium">
                              {nomePorConta.get(p.tenant_id) ?? "—"}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {referenteA(p)}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {FORMA[p.forma ?? ""] ?? p.forma ?? "—"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {p.valor_cents !== null ? emReais(p.valor_cents) : "—"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              {p.liquido_cents !== null ? emReais(p.liquido_cents) : "—"}
                            </TableCell>
                            <TableCell className="text-sm tabular-nums text-muted-foreground">
                              {p.credito_em ? diaBr(p.credito_em) : "—"}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={TOM_SITUACAO[situacao.tom]}>
                                {situacao.rotulo}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cupons" className="mt-4">
          <SecaoCupons />
        </TabsContent>

        <TabsContent value="por-fora" className="mt-4">
          <PagamentosPorFora />
        </TabsContent>

        <TabsContent value="boletos" className="mt-4">
          <BoletosPlano />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Rótulos do enum billing_mode. */
const MODO_COBRANCA: Record<string, string> = {
  plan: "Assinatura",
  credits: "Créditos",
  free: "Grátis",
};

// ---------------------------------------------------------------------------
// Pagamentos (pagamentos_plataforma): uma cobrança do Asaas por linha.
// ---------------------------------------------------------------------------

type Pagamento = Database["public"]["Functions"]["pagamentos_plataforma"]["Returns"][number];

/** billingType do Asaas. UNDEFINED é cobrança em que o cliente ainda escolhe a forma. */
const FORMA: Record<string, string> = {
  CREDIT_CARD: "Cartão",
  DEBIT_CARD: "Débito",
  PIX: "Pix",
  BOLETO: "Boleto",
  UNDEFINED: "A escolher",
  // Pagamento registrado por fora do checkout sem cobrança no Asaas (pagamentos_manuais).
  TRANSFER: "Transferência",
  CASH: "Dinheiro",
  OTHER: "Outro",
};

/** CONFIRMED = pago, dinheiro ainda a cair; RECEIVED = já caiu na conta. */
const STATUS_PAGO = ["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"];

/**
 * Cobrança removida no Asaas continua com o status de antes (PENDING): só o
 * tipo do último evento diz que ela saiu.
 */
function foiPago(p: Pagamento): boolean {
  return p.evento !== "PAYMENT_DELETED" && STATUS_PAGO.includes(p.status ?? "");
}

type TomSituacao = "ok" | "espera" | "alerta" | "neutro";

const TOM_SITUACAO: Record<TomSituacao, string> = {
  ok: "border-success/30 bg-success/10 text-success",
  espera: "border-primary/30 bg-primary/10 text-primary",
  alerta: "border-warning/30 bg-warning/10 text-warning",
  neutro: "text-muted-foreground",
};

function situacaoDoPagamento(p: Pagamento): { rotulo: string; tom: TomSituacao } {
  if (p.evento === "PAYMENT_DELETED") return { rotulo: "Removida", tom: "neutro" };
  switch (p.status) {
    case "RECEIVED":
    case "RECEIVED_IN_CASH":
      return { rotulo: "Recebido", tom: "ok" };
    case "CONFIRMED":
      return { rotulo: "Pago", tom: "ok" };
    case "PENDING":
    case "AWAITING_RISK_ANALYSIS":
      return { rotulo: "Aguardando", tom: "espera" };
    case "OVERDUE":
      return { rotulo: "Vencido", tom: "alerta" };
    case "REFUNDED":
      return { rotulo: "Estornado", tom: "neutro" };
    case "REFUND_REQUESTED":
    case "REFUND_IN_PROGRESS":
      return { rotulo: "Estorno pedido", tom: "alerta" };
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return { rotulo: "Contestado", tom: "alerta" };
    default:
      return { rotulo: p.status ?? "—", tom: "neutro" };
  }
}

function referenteA(p: Pagamento): string {
  if (p.origem === "creditos") return "Créditos";
  if (p.parcelas && p.parcelas > 1 && p.parcela) {
    return `Plano · parcela ${p.parcela} de ${p.parcelas}`;
  }
  return p.assinatura_id ? "Mensalidade" : "Plano";
}

/**
 * Como a conta paga o contrato, a partir do pagamento mais recente do plano:
 * "3x de R$ 1.257,20 · Cartão". Sem pagamento no painel (contratação anterior
 * ao registro dos avisos do Asaas), não inventa: volta vazio.
 */
function comoPaga(ciclo: string, ultimo: Pagamento | undefined): string {
  if (!ultimo) return "";
  const forma = FORMA[ultimo.forma ?? ""] ?? ultimo.forma ?? "";
  if (ultimo.parcelas && ultimo.parcelas > 1 && ultimo.valor_cents !== null) {
    return `${ultimo.parcelas}x de ${emReais(ultimo.valor_cents)} · ${forma}`;
  }
  return ciclo === "annual" ? `à vista · ${forma}` : forma;
}

/** "3 de 3 parcelas" no parcelado; "4 pagamentos" na mensalidade. */
function resumoDoPago(pagosConta: Pagamento[]): string {
  const ultimo = pagosConta[0];
  if (ultimo?.parcelamento_id && ultimo.parcelas && ultimo.parcelas > 1) {
    const pagas = pagosConta.filter((p) => p.parcelamento_id === ultimo.parcelamento_id).length;
    return `${pagas} de ${ultimo.parcelas} parcelas`;
  }
  return `${pagosConta.length} pagamento(s)`;
}

/**
 * Datas do Asaas chegam sem hora (AAAA-MM-DD). `new Date()` leria como
 * meia-noite UTC e, no Brasil, mostraria o dia anterior.
 */
function diaBr(dia: string): string {
  return dia.split("-").reverse().join("/");
}

/** Dia local em AAAA-MM-DD, para comparar com as datas do Asaas como texto. */
function diaIso(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
