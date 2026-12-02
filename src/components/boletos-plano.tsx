import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Copy, ExternalLink, FileText, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { aplicarDesconto, percentualDaOferta, useOfertaLancamento } from "@/lib/oferta-lancamento";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

// ---------------------------------------------------------------------------
// Plano pago por boleto. Boleto não existe no site nem no checkout, de propósito:
// só aparece quando um cliente pede, e quem gera é a plataforma, aqui.
//
// A edge boleto-plano cria no Asaas (mensal = assinatura com um boleto por mês;
// anual = um boleto só) ligada a uma contratação da conta. Quando o banco compensa,
// o asaas-webhook-prod libera a conta pelo mesmo caminho do cartão. As cobranças
// mostradas aqui são lidas do Asaas na hora. Regras: 20261202150000_boletos_plano.
// ---------------------------------------------------------------------------

type Cobranca = {
  id: string;
  vencimento: string | null;
  valor_cents: number | null;
  status: string | null;
  forma: string | null;
  pago_em: string | null;
  link_fatura: string | null;
  link_boleto: string | null;
};

type Boleto = {
  id: string;
  tenant_id: string;
  empresa: string | null;
  conta_status: string | null;
  conta_em_teste: boolean | null;
  conta_vence_em: string | null;
  contratacao_status: string | null;
  liberado_em: string | null;
  plan_code: string;
  plano: string;
  ciclo: "monthly" | "annual";
  valor_cents: number;
  valor_cheio_cents: number;
  desconto_percent: number | null;
  desconto_meses: number | null;
  primeiro_vencimento: string;
  email_cobranca: string;
  link_fatura: string | null;
  link_boleto: string | null;
  status: "ativo" | "cancelado";
  criado_em: string;
  cancelado_em: string | null;
  motivo_cancelamento: string | null;
  cobrancas: Cobranca[];
  erro_asaas: string | null;
};

type Criado = {
  valor_cents: number;
  vencimento: string;
  email: string;
  link_fatura: string | null;
  link_boleto: string | null;
};

type Plano = {
  code: string;
  name: string;
  price_month_cents: number | null;
  price_year_cents: number | null;
};

const PLANOS_PAGOS = ["team", "business", "scale"];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const emReais = (centavos: number) => brl.format(centavos / 100);

/** AAAA-MM-DD (data sem hora) em DD/MM/AAAA, sem passar por Date e fuso. */
function diaBr(dia: string): string {
  return dia.slice(0, 10).split("-").reverse().join("/");
}

/** Dia de Brasília (AAAA-MM-DD) de um instante. */
function diaDe(instante: string | number | Date): string {
  return new Date(instante).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function centavos(valor: string): number | null {
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

const TOM = {
  ok: "border-success/30 bg-success/10 text-success",
  espera: "border-primary/30 bg-primary/10 text-primary",
  alerta: "border-warning/30 bg-warning/10 text-warning",
  erro: "border-destructive/30 bg-destructive/10 text-destructive",
  apagado: "text-muted-foreground",
};

const PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

function situacaoDaCobranca(c: Cobranca): { rotulo: string; tom: keyof typeof TOM } {
  if (c.status && PAGO.includes(c.status)) {
    return { rotulo: c.pago_em ? `Pago em ${diaBr(c.pago_em)}` : "Pago", tom: "ok" };
  }
  if (c.status === "OVERDUE") return { rotulo: "Vencido", tom: "erro" };
  if (c.status === "PENDING") return { rotulo: "Aguardando", tom: "espera" };
  if (c.status === "REFUNDED") return { rotulo: "Estornado", tom: "apagado" };
  return { rotulo: c.status ?? "—", tom: "apagado" };
}

function situacaoDoBoleto(b: Boleto): { rotulo: string; tom: keyof typeof TOM } {
  if (b.status === "cancelado") return { rotulo: "Cancelado", tom: "apagado" };
  if (b.contratacao_status !== "provisioned") {
    return { rotulo: "Esperando o 1º pagamento", tom: "espera" };
  }
  if (b.conta_status === "past_due")
    return { rotulo: "Liberado · mensalidade atrasada", tom: "alerta" };
  if (b.conta_status === "suspended") return { rotulo: "Bloqueado", tom: "erro" };
  return { rotulo: "Pago · conta liberada", tom: "ok" };
}

/** A cobrança que o cliente tem que pagar agora: a vencida mais antiga, ou a próxima. */
function cobrancaEmAberto(b: Boleto): Cobranca | null {
  const abertas = b.cobrancas
    .filter((c) => c.status === "PENDING" || c.status === "OVERDUE")
    .sort((x, y) => String(x.vencimento ?? "").localeCompare(String(y.vencimento ?? "")));
  return abertas[0] ?? null;
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success("Link copiado.");
  } catch {
    toast.error("Não deu para copiar. Abra o boleto e copie da barra de endereço.");
  }
}

const ERROS: Record<string, string> = {
  forbidden: "Só a plataforma gera boleto.",
  plano_invalido: "Escolha um plano pago e ativo.",
  ciclo_invalido: "Escolha mensal ou anual.",
  vencimento_invalido: "O vencimento precisa ser de hoje até 60 dias.",
  valor_invalido: "O valor mínimo é R$ 5,00.",
  conta_nao_encontrada: "Conta não encontrada.",
  conta_inativa: "A conta está inativa. Reative em Empresas antes.",
  conta_isenta: "A conta é isenta de cobrança. Tire a isenção antes.",
  conta_sem_cnpj: "A conta não tem CNPJ ou CPF, e o boleto exige. Preencha em Empresas.",
  ja_tem_assinatura:
    "A conta já tem uma assinatura no Asaas (cartão). Cancele a antiga antes, senão as duas cobram.",
  ja_tem_boleto: "Já existe um boleto esperando pagamento para esta conta. Cancele-o antes.",
  email_invalido: "Informe um e-mail válido para o Asaas mandar o boleto.",
  plano_sem_preco: "Esse plano não tem preço para este ciclo.",
  motivo_obrigatorio: "Diga por que o boleto está sendo cancelado.",
  nao_encontrado: "Boleto não encontrado. Recarregue a página.",
  ja_cancelado: "Este boleto já foi cancelado.",
  boleto_pago: "O boleto já foi pago e liberou a conta: não dá para cancelar.",
};

async function mensagemDeErro(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const b = await error.context.json();
      const codigo: string = typeof b?.error === "string" ? b.error : "";
      const detail: string = typeof b?.detail === "string" ? b.detail : "";
      if (codigo === "asaas_error") return `O Asaas recusou: ${detail || "sem detalhe"}.`;
      return ERROS[codigo] ?? (detail || codigo || "Não foi possível concluir.");
    } catch {
      return "Não foi possível concluir.";
    }
  }
  return error instanceof Error ? error.message : "Não foi possível concluir.";
}

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>("boleto-plano", { body });
  if (error) throw error;
  if (!data) throw new Error("Resposta vazia.");
  return data;
}

export function BoletosPlano() {
  const queryClient = useQueryClient();
  const [gerando, setGerando] = useState(false);
  const [cancelando, setCancelando] = useState<Boleto | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["boletos-plano"],
    queryFn: async () => (await chamar<{ boletos: Boleto[] }>({ action: "listar" })).boletos,
  });

  useEffect(() => {
    if (error) void mensagemDeErro(error).then((m) => toast.error(m));
  }, [error]);

  const atualizar = () => {
    for (const queryKey of [
      ["boletos-plano"],
      ["financeiro-plataforma-tenants"],
      ["financeiro-plataforma-contratados"],
      ["financeiro-plataforma-pagamentos"],
      ["tenants-empresas"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 gap-4">
          <div className="space-y-1.5">
            <CardTitle className="text-base">Boletos</CardTitle>
            <CardDescription>
              Para o cliente que só paga por boleto. O boleto não aparece no site nem no checkout:
              só é gerado aqui. Quando o banco compensa (1 a 3 dias úteis), a conta é liberada
              sozinha, como no cartão.
            </CardDescription>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
              title="Ler de novo do Asaas"
            >
              <RefreshCw className={"h-4 w-4" + (isFetching ? " animate-spin" : "")} />
            </Button>
            <Button size="sm" onClick={() => setGerando(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Gerar boleto
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && <Skeleton className="h-24 w-full" />}
          {!isLoading && (data?.length ?? 0) === 0 && (
            <p className="rounded-md border border-border/60 py-10 text-center text-sm text-muted-foreground">
              Nenhum boleto gerado.
            </p>
          )}
          {data?.map((b) => (
            <LinhaBoleto key={b.id} boleto={b} onCancelar={() => setCancelando(b)} />
          ))}
        </CardContent>
      </Card>

      <GerarDialog aberto={gerando} onClose={() => setGerando(false)} onGerado={atualizar} />
      <CancelarDialog
        boleto={cancelando}
        onClose={() => setCancelando(null)}
        onCancelado={atualizar}
      />
    </div>
  );
}

function LinhaBoleto({ boleto: b, onCancelar }: { boleto: Boleto; onCancelar: () => void }) {
  const situacao = situacaoDoBoleto(b);
  const aberta = b.status === "ativo" ? cobrancaEmAberto(b) : null;
  const cancelado = b.status === "cancelado";
  // Anual pago não tem o que cancelar: o boleto já liberou os 12 meses.
  const podeCancelar =
    !cancelado && !(b.ciclo === "annual" && b.contratacao_status === "provisioned");

  return (
    <div className={"rounded-md border border-border/60 p-4 " + (cancelado ? "opacity-60" : "")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{b.empresa ?? "—"}</span>
            <Badge
              variant="outline"
              className={TOM[situacao.tom]}
              title={b.motivo_cancelamento ?? undefined}
            >
              {situacao.rotulo}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {b.plano} · {b.ciclo === "monthly" ? "mensal" : "anual"} · {emReais(b.valor_cents)}
            {b.ciclo === "monthly" ? " por mês" : ""}
            {b.desconto_percent !== null &&
              (b.desconto_meses !== null
                ? ` (${b.desconto_percent}% nos ${b.desconto_meses} primeiros meses, depois ${emReais(b.valor_cheio_cents)})`
                : ` (${b.desconto_percent}% de desconto)`)}
          </p>
          <p className="text-xs text-muted-foreground">
            Boleto vai para {b.email_cobranca} · gerado em{" "}
            {new Date(b.criado_em).toLocaleDateString("pt-BR")}
            {b.cancelado_em &&
              ` · cancelado em ${new Date(b.cancelado_em).toLocaleDateString("pt-BR")}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {aberta?.link_fatura && (
            <Button size="sm" variant="outline" onClick={() => void copiar(aberta.link_fatura!)}>
              <Copy className="mr-2 h-4 w-4" />
              Copiar link do boleto
            </Button>
          )}
          {podeCancelar && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={onCancelar}
            >
              {b.contratacao_status === "provisioned" ? "Cancelar assinatura" : "Cancelar"}
            </Button>
          )}
        </div>
      </div>

      {b.erro_asaas && (
        <p className="mt-3 text-xs text-destructive">
          Não deu para ler o Asaas agora: {b.erro_asaas}
        </p>
      )}

      {b.cobrancas.length > 0 && (
        <ul className="mt-3 divide-y divide-border/60 rounded-md border border-border/60 text-sm">
          {b.cobrancas.slice(0, 6).map((c) => {
            const s = situacaoDaCobranca(c);
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span className="tabular-nums">
                  {c.vencimento ? `Vence ${diaBr(c.vencimento)}` : "—"}
                  {c.valor_cents !== null && (
                    <span className="text-muted-foreground"> · {emReais(c.valor_cents)}</span>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  <Badge variant="outline" className={TOM[s.tom]}>
                    {s.rotulo}
                  </Badge>
                  {c.link_fatura && (
                    <a
                      href={c.link_fatura}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline"
                    >
                      Abrir
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                  {c.link_boleto && (
                    <a
                      href={c.link_boleto}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline"
                    >
                      PDF
                      <FileText className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gerar
// ---------------------------------------------------------------------------

function GerarDialog({
  aberto,
  onClose,
  onGerado,
}: {
  aberto: boolean;
  onClose: () => void;
  onGerado: () => void;
}) {
  const [tenantId, setTenantId] = useState("");
  const [planCode, setPlanCode] = useState("");
  const [ciclo, setCiclo] = useState<"monthly" | "annual">("monthly");
  const [vencimento, setVencimento] = useState("");
  const [valor, setValor] = useState("");
  const [valorMexido, setValorMexido] = useState(false);
  const [email, setEmail] = useState("");
  const [criado, setCriado] = useState<Criado | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setTenantId("");
    setPlanCode("");
    setCiclo("monthly");
    setVencimento(somarDias(diaDe(Date.now()), 3));
    setValor("");
    setValorMexido(false);
    setEmail("");
    setCriado(null);
  }, [aberto]);

  const { data: empresas } = useQuery({
    queryKey: ["boletos-plano-empresas"],
    enabled: aberto,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("id, name, cnpj, plan_code, billing_email, billing_exempt, billing_exempt_until")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      const agora = Date.now();
      return (data ?? []).filter(
        (t) =>
          !t.billing_exempt ||
          (!!t.billing_exempt_until && new Date(t.billing_exempt_until).getTime() <= agora),
      );
    },
  });

  const { data: planos } = useQuery({
    queryKey: ["boletos-plano-planos"],
    enabled: aberto,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("code, name, price_month_cents, price_year_cents")
        .in("code", PLANOS_PAGOS)
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as Plano[];
    },
  });

  const { data: oferta } = useOfertaLancamento(aberto);
  const pct = percentualDaOferta(oferta);
  const plano = planos?.find((p) => p.code === planCode) ?? null;
  const cheio = plano
    ? ciclo === "annual"
      ? plano.price_year_cents
      : plano.price_month_cents
    : null;
  const sugerido = cheio ? (pct !== null ? aplicarDesconto(cheio, pct) : cheio) : null;

  // Valor acompanha plano e ciclo até alguém digitar outro.
  useEffect(() => {
    if (!valorMexido) setValor(sugerido ? (sugerido / 100).toFixed(2) : "");
  }, [sugerido, valorMexido]);

  const valorCents = centavos(valor);
  const usaOferta = pct !== null && sugerido !== null && valorCents === sugerido;

  const escolherConta = (id: string) => {
    setTenantId(id);
    const t = empresas?.find((x) => x.id === id);
    setEmail(t?.billing_email ?? "");
    if (t?.plan_code && PLANOS_PAGOS.includes(t.plan_code)) setPlanCode(t.plan_code);
  };
  const conta = empresas?.find((x) => x.id === tenantId) ?? null;

  const mutation = useMutation({
    mutationFn: () =>
      chamar<Criado>({
        action: "criar",
        tenant_id: tenantId,
        plan_code: planCode,
        ciclo,
        vencimento,
        // Sem mexer, quem calcula é o servidor: mesmo preço do site, com a janela do desconto.
        valor_cents: valorMexido && valorCents !== sugerido ? valorCents : undefined,
        email: email.trim() || undefined,
      }),
    onSuccess: (r) => {
      onGerado();
      setCriado(r);
    },
    onError: async (err) => toast.error(await mensagemDeErro(err)),
  });

  const submeter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return toast.error("Escolha a conta.");
    if (!plano) return toast.error("Escolha o plano.");
    if (!vencimento) return toast.error("Escolha o vencimento.");
    if (valorCents === null || valorCents < 500) return toast.error("O valor mínimo é R$ 5,00.");
    mutation.mutate();
  };

  const hoje = diaDe(Date.now());

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {criado ? (
          <>
            <DialogHeader>
              <DialogTitle>Boleto gerado</DialogTitle>
              <DialogDescription>
                {emReais(criado.valor_cents)}, vence em {diaBr(criado.vencimento)}. O Asaas também
                manda o boleto para {criado.email}.
                {ciclo === "monthly" &&
                  " Nos próximos meses ele gera e manda um boleto novo sozinho, no mesmo dia."}
              </DialogDescription>
            </DialogHeader>
            {criado.link_fatura ? (
              <div className="space-y-2">
                <Label>Link para mandar ao cliente</Label>
                <div className="flex gap-2">
                  <Input readOnly value={criado.link_fatura} onFocus={(e) => e.target.select()} />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void copiar(criado.link_fatura!)}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                {criado.link_boleto && (
                  <a
                    href={criado.link_boleto}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm underline-offset-2 hover:underline"
                  >
                    Abrir o PDF do boleto
                    <FileText className="h-3.5 w-3.5" aria-hidden />
                  </a>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                O Asaas ainda não devolveu o link. Ele aparece na lista em alguns segundos (botão de
                recarregar).
              </p>
            )}
            <DialogFooter>
              <Button type="button" onClick={onClose}>
                Fechar
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Gerar boleto</DialogTitle>
              <DialogDescription>
                Cria a cobrança no Asaas ligada à conta. Quando o boleto é pago, a conta sai do
                teste e fica ativa no plano escolhido, sem ninguém precisar registrar nada.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submeter} className="space-y-4">
              <div className="space-y-2">
                <Label>Conta *</Label>
                <Select value={tenantId} onValueChange={escolherConta}>
                  <SelectTrigger>
                    <SelectValue placeholder="Quem vai pagar" />
                  </SelectTrigger>
                  <SelectContent>
                    {empresas?.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {conta && !conta.cnpj && (
                  <p className="text-xs text-destructive">
                    Esta conta não tem CNPJ, e o boleto exige. Preencha em Empresas antes.
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Plano *</Label>
                  <Select value={planCode} onValueChange={setPlanCode}>
                    <SelectTrigger>
                      <SelectValue placeholder="Plano" />
                    </SelectTrigger>
                    <SelectContent>
                      {planos?.map((p) => (
                        <SelectItem key={p.code} value={p.code}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Cobrança *</Label>
                  <Select value={ciclo} onValueChange={(v) => setCiclo(v as "monthly" | "annual")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly">Mensal (um boleto por mês)</SelectItem>
                      <SelectItem value="annual">Anual (um boleto só)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bp-valor">Valor (R$) *</Label>
                  <Input
                    id="bp-valor"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="5"
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value);
                      setValorMexido(true);
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bp-vence">
                    {ciclo === "monthly" ? "1º vencimento *" : "Vencimento *"}
                  </Label>
                  <Input
                    id="bp-vence"
                    type="date"
                    value={vencimento}
                    min={hoje}
                    max={somarDias(hoje, 60)}
                    onChange={(e) => setVencimento(e.target.value)}
                  />
                </div>
              </div>
              {plano && cheio !== null && (
                <p className="text-xs text-muted-foreground">
                  {usaOferta && pct !== null
                    ? ciclo === "monthly" && oferta?.discount_months
                      ? `Preço do site: ${pct}% de desconto nos ${oferta.discount_months} primeiros meses, depois ${emReais(cheio)} por mês (o Asaas passa a cobrar o valor cheio sozinho).`
                      : `Preço do site: ${pct}% de desconto sobre ${emReais(cheio)}.`
                    : valorMexido
                      ? `Valor combinado à mão: fica fixo. O preço do site seria ${emReais(sugerido ?? cheio)}.`
                      : `Preço de tabela: ${emReais(cheio)}.`}
                  {ciclo === "monthly" && " Os próximos boletos vencem sempre no mesmo dia do mês."}
                </p>
              )}

              <div className="space-y-2">
                <Label htmlFor="bp-email">E-mail que recebe o boleto</Label>
                <Input
                  id="bp-email"
                  type="email"
                  value={email}
                  placeholder="Vazio = e-mail de cobrança da conta"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Voltar
                </Button>
                <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending ? "Gerando…" : "Gerar boleto"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Cancelar
// ---------------------------------------------------------------------------

function CancelarDialog({
  boleto,
  onClose,
  onCancelado,
}: {
  boleto: Boleto | null;
  onClose: () => void;
  onCancelado: () => void;
}) {
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    if (boleto) setMotivo("");
  }, [boleto]);

  const pago = boleto?.contratacao_status === "provisioned";

  const mutation = useMutation({
    mutationFn: () =>
      chamar<{ libera_ate: string | null }>({
        action: "cancelar",
        id: boleto?.id,
        motivo: motivo.trim(),
      }),
    onSuccess: (r) => {
      onCancelado();
      toast.success(
        r.libera_ate
          ? `Assinatura cancelada. A conta segue liberada até ${diaBr(r.libera_ate)}, o fim do mês já pago.`
          : "Boleto cancelado no Asaas.",
      );
      onClose();
    },
    onError: async (err) => toast.error(await mensagemDeErro(err)),
  });

  return (
    <Dialog open={boleto !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar boleto — {boleto?.empresa}</DialogTitle>
          <DialogDescription>
            {pago
              ? boleto?.ciclo === "monthly"
                ? "A assinatura é cancelada no Asaas e para de gerar boletos. A conta segue liberada até o fim do mês já pago e depois é bloqueada."
                : "Este boleto já foi pago."
              : "O boleto é apagado no Asaas e deixa de valer. A conta continua como está."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!motivo.trim()) {
              toast.error("Diga por que o boleto está sendo cancelado.");
              return;
            }
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="bcan-motivo">Motivo *</Label>
            <Textarea
              id="bcan-motivo"
              value={motivo}
              rows={2}
              placeholder="Ex.: cliente desistiu; valor errado"
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Voltar
            </Button>
            <Button type="submit" variant="destructive" disabled={mutation.isPending}>
              {mutation.isPending ? "Cancelando…" : "Cancelar boleto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
