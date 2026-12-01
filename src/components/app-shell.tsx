import { type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { UserMenu } from "@/components/user-menu";
import { HealthPill } from "@/components/ui-shell/health-pill";
import { AmbientBackground } from "@/components/ui-shell/ambient-background";
import { BillingBanner } from "@/components/billing-banner";
import { AjusteDeUsuarios } from "@/components/ajuste-de-usuarios";
import { CaixaSugestoes } from "@/components/caixa-sugestoes";
import { Novidades } from "@/components/novidades";
import { OnboardingTour } from "@/components/onboarding/onboarding-tour";
import { OttoAjudante } from "@/components/otto/otto-ajudante";
import { Button } from "@/components/ui/button";
import { useJaContratou } from "@/hooks/use-ja-contratou";
import { BrilhoDeNatal, Neve, PiscaPisca, PreviaDoNatal } from "@/components/natal/enfeites";
import { useNatal } from "@/lib/natal";
import { URL_DOWNLOAD_AGENTE } from "@/lib/download-agente";

const routeLabels: Record<string, string> = {
  "/dashboard": "Visão geral",
  "/dispositivos": "Dispositivos",
  "/clientes": "Clientes",
  "/auditoria": "Auditoria",
  "/usuarios": "Usuários",
  "/monitoramento": "Monitoramento",
  "/financeiro": "Financeiro",
  "/empresas": "Empresas",
  "/integracoes": "Integrações",
  "/configuracoes": "Configurações",
  "/sugestoes": "Sugestões",
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const current =
    Object.entries(routeLabels).find(
      ([p]) => pathname === p || pathname.startsWith(p + "/"),
    )?.[1] ?? "";

  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      const uid = userData.user?.id;
      if (!uid) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, role, tenant_id")
        .eq("id", uid)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const isSuper = me?.role === "super_admin";

  const { data: tenant } = useQuery({
    queryKey: ["tenant-name", me?.tenant_id],
    enabled: !!me?.tenant_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select(
          "name, billing_status, billing_invoice_url, past_due_since, is_trial, plan_expires_at, billing_exempt, plan_code, billing_mode, asaas_customer_id, seat_limit",
        )
        .eq("id", me!.tenant_id as string)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // Preço do plano da conta. É ele — não o campo legado `is_trial` — que diz se
  // existe ciclo de plano: o Individual grátis custa 0 e portanto não tem teste
  // nem vencimento, mesmo que a conta tenha nascido com esses campos gravados.
  const { data: plano } = useQuery({
    queryKey: ["tenant-plan-price", tenant?.plan_code],
    enabled: !!tenant?.plan_code,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("price_month_cents, is_custom")
        .eq("code", tenant!.plan_code as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const planoPago = !!plano && (plano.is_custom || (plano.price_month_cents ?? 0) > 0);
  const contaGratuita =
    (tenant?.billing_mode === "free" || tenant?.billing_mode === "credits") && !planoPago;

  const { data: jaContratou } = useJaContratou(me?.tenant_id);

  const { data: activeUsers } = useQuery({
    queryKey: ["active-users-count", me?.tenant_id],
    enabled: !!me?.tenant_id && !isSuper,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", me!.tenant_id as string)
        .eq("is_active", true)
        .neq("role", "super_admin");
      if (error) throw error;
      return count ?? 0;
    },
  });

  // Plano com menos vagas que a equipe (contratou plano menor): o administrador só
  // volta ao painel depois de escolher quem fica bloqueado. A contagem só vale para
  // ele, porque o técnico não enxerga os colegas; o técnico descobre ao conectar.
  const ajustarUsuarios =
    me?.role === "admin" &&
    !!me.tenant_id &&
    tenant?.seat_limit != null &&
    activeUsers != null &&
    activeUsers > tenant.seat_limit;

  const scopeLabel = isSuper ? "Plataforma" : (tenant?.name ?? "");
  const natal = useNatal();

  return (
    <SidebarProvider
      style={{ "--sidebar-width": "14rem", "--sidebar-width-icon": "4rem" } as React.CSSProperties}
    >
      {/* Camada de ambiente: `fixed`, atrás de tudo, sem eventos. Só existe
          dentro do shell autenticado — a tela de login não a recebe. */}
      <AmbientBackground />
      {/* Tema de Natal (lib/natal.ts): liga sozinho de 1º/12 a 6/1. Atrás do
          conteúdo, como o ambiente; o login não passa por aqui. */}
      {natal.ativo && <BrilhoDeNatal />}
      {natal.pecas.neve && <Neve />}
      {/* `af-app` é o escopo do acabamento visual do painel (ver styles.css).
          Fica AQUI, e não no <html>, para que a tela de login — que usa os
          mesmos componentes de UI — não herde nada disso. */}
      <div
        className="af-app min-h-screen flex w-full text-foreground relative z-10"
        data-natal-cartoes={natal.pecas.cartoes ? "" : undefined}
      >
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          {/* Translúcida, para a barra ler como parte do fundo em vez de uma
              faixa colada por cima. Sem `backdrop-blur`: o `<main>` tem rolagem
              própria, então nada passa por baixo desta barra — atrás dela só
              existe a camada de ambiente, que já é suave. Borrar o que já está
              borrado não muda pixel e ainda obrigaria a refazer o filtro a cada
              repintura da constelação. */}
          {/* `relative z-20`: o pisca-pisca pendura da borda de baixo e passa por
              cima do topo do conteúdo. */}
          <header className="relative z-20 h-14 flex items-center gap-3 border-b border-border-subtle bg-background/55 px-4">
            <SidebarTrigger className="h-7 w-7 text-text-dim hover:text-foreground" />
            <div className="h-4 w-px bg-border-subtle" aria-hidden />
            <nav aria-label="Local" className="flex items-center gap-2 text-[13px] min-w-0">
              {scopeLabel && (
                <>
                  <span className="text-text-dim truncate">{scopeLabel}</span>
                  <span className="text-text-dim shrink-0">/</span>
                </>
              )}
              <span className="font-medium text-foreground truncate">{current}</span>
            </nav>
            <div className="ml-auto flex items-center gap-3">
              {me && <OttoAjudante isSuper={isSuper} />}
              {/* Atalho para a página de download do agente. Abre em aba nova
                  de propósito: quem clica está no meio de um atendimento e não
                  pode perder o painel de vista — a instalação acontece do lado
                  do cliente, em paralelo. */}
              <Button
                asChild
                size="sm"
                variant="ghost"
                className="gap-1.5 px-2.5 text-text-dim hover:text-foreground"
              >
                <a
                  href={URL_DOWNLOAD_AGENTE}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abre a página de download em uma nova aba"
                >
                  <Download />
                  {/* Em tela estreita sobra só o ícone; o rótulo continua no
                      acessível, senão o botão vira um link sem nome. */}
                  <span className="hidden sm:inline">Baixar agente</span>
                  <span className="sr-only sm:hidden">Baixar agente</span>
                </a>
              </Button>
              {/* key: trocar de conta no mesmo navegador rele o "ja visto" da conta nova. */}
              {me && <Novidades key={me.id} userId={me.id} role={me.role} />}
              {/* A ASP nao manda sugestao para si mesma: ela le as dos clientes em
                  Plataforma > Sugestoes. */}
              {me && !isSuper && <CaixaSugestoes />}
              <HealthPill enabled={isSuper} />
              <div data-tour="user-menu" className="flex items-center">
                <UserMenu />
              </div>
            </div>
            {natal.pecas.luzes && <PiscaPisca />}
          </header>
          {/* Sem fundo próprio: a camada de ambiente precisa aparecer por trás
              do conteúdo. Quem pinta o fundo é o `body` (ver styles.css). */}
          <main className="flex-1 overflow-auto">
            {!isSuper && (
              <BillingBanner
                status={tenant?.billing_status}
                invoiceUrl={tenant?.billing_invoice_url}
                pastDueSince={tenant?.past_due_since}
                canPay={me?.role === "admin"}
                isTrial={tenant?.is_trial}
                planExpiresAt={tenant?.plan_expires_at}
                billingExempt={tenant?.billing_exempt}
                currentPlanCode={tenant?.plan_code}
                activeUsers={activeUsers}
                contaGratuita={contaGratuita}
                nuncaContratou={!!tenant && !tenant.asaas_customer_id && jaContratou === false}
              />
            )}
            {ajustarUsuarios ? (
              <AjusteDeUsuarios
                tenantId={me.tenant_id as string}
                meId={me.id}
                vagas={tenant.seat_limit as number}
              />
            ) : (
              children
            )}
          </main>
        </div>
      </div>
      <OnboardingTour userId={me?.id} role={me?.role} />
      {import.meta.env.DEV && <PreviaDoNatal />}
    </SidebarProvider>
  );
}
