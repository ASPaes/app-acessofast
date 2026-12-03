import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  useQuery,
  useQueryClient,
  useMutation,
  useInfiniteQuery,
  keepPreviousData,
  type QueryClient,
} from "@tanstack/react-query";
import { AnuncioSlot } from "@/components/anuncio-slot";
import { supabase } from "@/integrations/supabase/client";
import { mensagemContaBloqueada } from "@/lib/conta-bloqueada";
import { mensagemSemPedidoDeCadastro } from "@/lib/sem-pedido-de-cadastro";
import { buscarTodas } from "@/lib/buscar-todas";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { MonitorSmartphone, Search, Monitor, Smartphone, Plus, Copy, Check, Pencil, PowerOff, Power, MoreHorizontal, Star, List, LayoutGrid, KeyRound, FolderTree, ChevronLeft, ChevronRight, ChevronDown, Tag, X, Coins, Gift, CalendarDays, Activity, Settings2, Trash2, AlertTriangle, MessageCircle, Phone, Eye, EyeOff, Loader2, RefreshCw, CheckCircle2, Lock, LockOpen, StickyNote, Clock } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatarTelefone } from "@/lib/clientes";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  NotaObservacao,
  SwitchObservacaoHover,
  useObservacaoHover,
} from "@/components/nota-observacao";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { tituloSemStatus, type StatusDispositivo } from "@/lib/presenca";
import { useHorarioAcesso } from "@/hooks/use-horario-acesso";
import { useBuscaClientes } from "@/hooks/use-busca-clientes";
import { PAPEIS_ISENTOS_DO_HORARIO, textoForaDoHorario } from "@/lib/horario-acesso";
import { COMANDO_ATUALIZAR_AGENTE } from "@/lib/download-agente";
import { Otto, OttoVazio } from "@/components/otto/otto";
import { OttoMini } from "@/components/otto/otto-mini";
import { useAtenderPedido } from "@/lib/otto-pedidos";
import {
  MARKER_COLOR_TOKENS,
  SeletorMarcadores,
  markerClasses,
  markerDotClass,
  pickMarkerColor,
  type DeviceMarker,
} from "@/components/marcadores";

type ProvisionResult = {
  device_id?: string;
  rustdesk_id?: string;
  password?: string;
  note?: string;
  error?: string;
};

type AdoptResult = {
  device_id?: string;
  rustdesk_id?: string;
  was_inserted?: boolean;
  // A adoção não gera senha: quem gera é o agente da máquina, que aplica nela mesma
  // e reporta ao painel. Em device novo isso chega alguns segundos depois.
  awaiting_agent?: boolean;
  note?: string;
  hostname?: string;
  os?: string;
  error?: string;
};

// Resposta do connect-device em modo probe (só diz se o painel já tem a senha).
type ProbeResult = {
  probe?: boolean;
  has_secret?: boolean;
  awaiting_agent?: boolean;
  error?: string;
};

// Instalação nova: o agente sorteia a senha e APLICA na máquina já no boot do
// serviço, mas só consegue reportá-la ao painel depois da adoção (antes disso o
// rotate-device-secret recusa — o device ainda não existe). Nesse intervalo o painel
// não tem senha nenhuma, e é isso que esperamos aqui: entregar outra senha seria
// entregar uma que não está no endpoint. Com o agente atual a espera é de segundos.
const AGUARDO_SENHA_MS = 120_000;
const AGUARDO_POLL_MS = 3000;

type ConnectResult = {
  rustdesk_id?: string;
  password?: string;
  deep_link?: string;
  source?: "free" | "credit" | "plan" | null;
  charged?: boolean;
  // Dispositivo privado e quem pediu não é admin: a conexão sai sem senha (password
  // null) e entra por aceite manual na máquina.
  privado?: boolean;
  // Billing B1: quando a conta precisa escolher entre free e crédito, o
  // connect-device responde isto SEM emitir senha (needs_choice).
  needs_choice?: boolean;
  free_remaining?: number;
  credit_balance?: number;
  error?: string;
};

type AddressBookRow = {
  id: string;
  rustdesk_id: string;
  alias: string | null;
  device_group: string | null;
  os: string | null;
  last_online: string | null;
  agent_version: string | null;
  created_at: string;
  tenant_id: string | null;
  is_active: boolean;
  // Quando true o servidor descarta o `presence` desta máquina. Fica na linha
  // por causa do texto do selo "Sem status", que explica o motivo do descarte.
  // A DECISÃO de status não é tomada aqui — vem pronta em status_presenca.
  ignorar_presenca: boolean;
  // Dispositivo privado: técnico conecta sem senha, só por aceite manual.
  privado: boolean;
  // Nota livre sobre a máquina, escrita e lida no painel (ObservacoesDialog).
  observacoes: string | null;
  client_id: string | null;
  // Cliente e empresa vêm resolvidos pela view, não por embedding.
  cliente_nome: string | null;
  cliente_documento: string | null;
  cliente_documento_tipo: string | null;
  cliente_telefone: string | null;
  empresa_nome: string | null;
  // A resposta do banco. Ver a migration 20260918120000: esta coluna é a fonte
  // única, e nenhuma tela recalcula presença a partir de last_online.
  status_presenca: StatusDispositivo;
};

// ---------------------------------------------------------------- lista no banco
//
// Desde 01/12/2026 a tela não baixa mais o cadastro inteiro: busca, filtros e
// paginação rodam no banco (migration 20261201190000) e chega só a página que
// aparece. Antes ela baixava tudo e filtrava aqui — e a API corta em 1000 linhas
// sem avisar (um .limit(500) já tinha escondido 20 computadores do super_admin).

const POR_PAGINA = 50;

// Os filtros da tela no formato das funções do banco. p_empresa só estreita o
// que a RLS já deixou ver; quem não é super_admin nunca o preenche.
type FiltrosDispositivos = {
  p_busca?: string;
  p_empresa?: string;
  p_inativos: boolean;
  p_so_favoritos: boolean;
  p_so_desconhecidos: boolean;
  p_marcadores?: string[];
};

type PaginaDispositivos = { linhas: AddressBookRow[]; total: number };

// Números do topo e a régua de versão "em dia" (public.resumo_dispositivos).
type ResumoDispositivos = {
  cadastrados: number;
  online: number;
  atendimento: number;
  offline: number;
  sem_status: number;
  desconhecidos: number;
  versao_windows: string | null;
  versao_macos?: string | null;
  versao_android: string | null;
};

// Uma linha da visão agrupada (public.grupos_dispositivos).
type GrupoDispositivos = {
  chave: string;
  rotulo: string;
  dispositivos: number;
  online: number;
  atendimento: number;
  offline: number;
  sem_status: number;
  ultimo: string | null;
  documento: string | null;
  documento_tipo: string | null;
  total: number;
};

async function buscarPaginaDispositivos(
  filtros: FiltrosDispositivos,
  offset: number,
  grupo?: string,
): Promise<PaginaDispositivos> {
  const { data, error } = await supabase.rpc("listar_dispositivos", {
    ...filtros,
    p_grupo: grupo,
    p_limite: POR_PAGINA,
    p_offset: offset,
  });
  if (error) throw error;
  // O cast vem da mesma limitação de sempre: o gerador de tipos não sabe que
  // id/rustdesk_id/created_at/is_active são não-nulos, nem que status_presenca
  // só assume os valores de StatusDispositivo (a view decide; ver presenca.ts).
  const linhas = (data ?? []) as unknown as (AddressBookRow & { total: number })[];
  return { linhas, total: Number(linhas[0]?.total ?? 0) };
}

// Procura uma máquina nas páginas que estão na tela agora (lista, grade ou um
// grupo aberto). É o que o Conectar e o tempo real usam: antes a lista inteira
// estava na memória; agora só o que aparece — que é justamente o que importa.
function acharNaTela(qc: QueryClient, id: string): AddressBookRow | undefined {
  // Só as consultas ATIVAS: páginas e filtros antigos continuam no cache por uns
  // minutos e não estão na tela.
  for (const [, valor] of qc.getQueriesData<unknown>({ queryKey: ["address_book"], type: "active" })) {
    const v = valor as { linhas?: AddressBookRow[]; pages?: PaginaDispositivos[] } | undefined;
    const paginas = v?.pages ?? (v?.linhas ? [{ linhas: v.linhas, total: 0 }] : []);
    for (const p of paginas) {
      const d = p.linhas.find((x) => x.id === id);
      if (d) return d;
    }
  }
  return undefined;
}

function Paginacao({
  pagina,
  total,
  rotulo,
  onMudar,
}: {
  pagina: number;
  total: number;
  rotulo: string;
  onMudar: (pagina: number) => void;
}) {
  if (total <= POR_PAGINA) return null;
  const ultima = Math.ceil(total / POR_PAGINA) - 1;
  const de = pagina * POR_PAGINA + 1;
  const ate = Math.min(total, (pagina + 1) * POR_PAGINA);
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span className="tabular-nums">
        {de}–{ate} de {total} {rotulo}
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pagina <= 0}
          onClick={() => onMudar(pagina - 1)}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Anterior
        </Button>
        <span className="tabular-nums">
          {pagina + 1} / {ultima + 1}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pagina >= ultima}
          onClick={() => onMudar(pagina + 1)}
        >
          Próxima
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// Computadores de um grupo aberto na visão agrupada, de 50 em 50: o "Sem grupo"
// do super_admin passa de 200 máquinas, e abrir o grupo não pode voltar a ser
// "baixar tudo".
function DispositivosDoGrupo({
  chave,
  filtros,
  colunas,
  renderLinha,
}: {
  chave: string;
  filtros: FiltrosDispositivos;
  colunas: number;
  renderLinha: (d: AddressBookRow) => ReactNode;
}) {
  const grupo = useInfiniteQuery({
    queryKey: ["address_book", "grupo", chave, filtros],
    initialPageParam: 0,
    refetchInterval: 30_000,
    queryFn: ({ pageParam }) => buscarPaginaDispositivos(filtros, pageParam, chave),
    getNextPageParam: (ultima, todas) => {
      const carregadas = todas.reduce((s, p) => s + p.linhas.length, 0);
      return carregadas < ultima.total ? carregadas : undefined;
    },
  });
  if (grupo.isLoading) {
    return (
      <TableRow>
        <TableCell colSpan={colunas}>
          <Skeleton className="h-4 w-48" />
        </TableCell>
      </TableRow>
    );
  }
  const linhas = grupo.data?.pages.flatMap((p) => p.linhas) ?? [];
  const total = grupo.data?.pages[0]?.total ?? 0;
  return (
    <>
      {linhas.map((d) => renderLinha(d))}
      {grupo.hasNextPage && (
        <TableRow>
          <TableCell colSpan={colunas} className="text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={grupo.isFetchingNextPage}
              onClick={() => grupo.fetchNextPage()}
            >
              {grupo.isFetchingNextPage
                ? "Carregando…"
                : `Mostrar mais (${linhas.length} de ${total})`}
            </Button>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function formatarDocumento(
  document: string | null | undefined,
  document_type: string | null | undefined,
): string | null {
  if (!document) return null;
  const digits = document.replace(/\D/g, "");
  if (document_type === "cnpj" && digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  if (document_type === "cpf" && digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  return document;
}

// Plataforma do endpoint, lida do `os` que o agente/matricula ja grava em
// address_book. UNICO lugar onde mora a regra "isto e um movel" — mexer aqui
// muda, de uma vez, o icone da lista, o aviso do modal de conexao e o balde de
// comparacao de versao do agente (plataformaDe, abaixo).
//
// O aviso do modal nao e cosmetico (ver MOBILE-DESIGN.md §4): no Android o
// acesso e ASSISTIDO — alguem precisa aceitar o compartilhamento na tela do
// aparelho — e o tecnico tem que saber disso ANTES de gastar o atendimento.
function isMobileOs(os: string | null | undefined): boolean {
  if (!os) return false;
  return /android/i.test(os);
}

function tempoRelativo(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60000);
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} d`;
}

// Versao do agente (coluna Agente). O rotulo gravado pelo agente e
// "AAAA.MM.DD-<sha7>" (ver build-agent.yml no repo do agente): os 10 primeiros
// caracteres sao a data do build, em largura fixa — entao comparar as strings ja
// ordena por recencia e nao precisamos de semver aqui. Build local sai como "dev"
// e nao casa o formato: vira null (desconhecida) e nunca e eleito "o mais novo".
const VERSAO_AGENTE_RE = /^\d{4}\.\d{2}\.\d{2}/;

function dataDaVersao(v: string | null | undefined): string | null {
  if (!v || !VERSAO_AGENTE_RE.test(v)) return null;
  return v.slice(0, 10);
}

// Maquina recem-adotada ainda esta se instalando: a linha do address_book nasce
// na adocao SEM versao (a matricula nao carrega agent_version), a versao so chega
// no primeiro presence, e e a do agente embutido no instalador — que congela a
// versao do dia em que foi gerado. So depois o auto-update troca para a alvo e
// reinicia (~5-8 min de ponta a ponta). Sem esta janela, uma instalacao nova e
// saudavel aparecia como "desatualizado" e depois desfilava versoes em amarelo.
const JANELA_INSTALACAO_MS = 15 * 60 * 1000;

function emInstalacao(d: { created_at: string }): boolean {
  return Date.now() - new Date(d.created_at).getTime() < JANELA_INSTALACAO_MS;
}

// Balde de comparacao de versao: Windows, Mac e Android tem builds e cadencias
// diferentes, entao "o mais novo" so faz sentido dentro de uma plataforma. O os
// do address_book e gravado na matricula: "Windows <build>" pelo enroll.go,
// "macOS <versao>" pelo agente do Mac, "Android <versao>" pelo agente embutido.
//
// Delega a isMobileOs de proposito: sao a MESMA pergunta ("e movel?") com
// retornos diferentes, e duas copias do teste divergiriam calado — a lista
// mostraria icone de celular enquanto a coluna Agente comparava o aparelho
// contra os builds de Windows.
//
// O Mac tem balde proprio desde 03/12/2026: o primeiro Mac (agente de 02/12)
// caiu no balde do Windows e pintou de laranja todo Windows na versao-alvo.
// O teste "macos%" e o mesmo do banco (resumo_dispositivos e os resolve_*).
function plataformaDe(os: string | null | undefined): string {
  if (isMobileOs(os)) return "android";
  if (os && /^macos/i.test(os.trim())) return "macos";
  return "windows";
}

// Billing (coluna Consumo + cards). Dia corrente em America/Sao_Paulo (GMT-3),
// mesma referencia do reset do free.
function todaySP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

// Duracao restante humana a partir de ms. >1h -> "1h 4m"; <1h -> "4m 10s"; <1m -> "10s".
function fmtRestante(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

type AtendimentoAtivo = {
  source: "free" | "credit" | "plan";
  hard_cap_at: string | null;
  window_expires_at: string;
};

// Prazo relevante: free corta em hard_cap_at; credito nao corta -> janela de
// reconexao (window_expires_at). Coincidem no free (2h).
function prazoAtendimento(a: AtendimentoAtivo): number {
  const iso = a.source === "free" ? (a.hard_cap_at ?? a.window_expires_at) : a.window_expires_at;
  return new Date(iso).getTime();
}

async function invokeErrorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const b = await error.context.json();
      return b?.detail ?? b?.error ?? error.message;
    } catch {
      return error.message;
    }
  }
  return (error as { message?: string })?.message ?? "Erro ao chamar a função";
}

export const Route = createFileRoute("/_authenticated/dispositivos")({
  head: () => ({
    meta: [{ title: "Dispositivos — Acessofast" }, { name: "robots", content: "noindex" }],
  }),
  component: DispositivosPage,
});

function DispositivosPage() {
  const [q, setQ] = useState("");
  // A busca vai ao banco: espera a pessoa parar de digitar (300 ms) em vez de
  // mandar uma consulta por tecla.
  const [buscaAplicada, setBuscaAplicada] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBuscaAplicada(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const [tenantFilter, setTenantFilter] = useState<string>("all");
  const [showInativos, setShowInativos] = useState(false);
  const [soFavoritos, setSoFavoritos] = useState(false);
  // TEMPORARIO — rodada de bootstrap da frota (ver ATUALIZACAO-FROTA.md). Maquina
  // que nunca reportou versao e maquina sem auto-update: o campo agent_version
  // nasceu junto com o cliente de update, entao "desconhecida" quer dizer build
  // anterior a 12/08/2026, e nenhuma release que a gente publique a alcanca. A
  // unica saida e uma sessao remota manual — e para isso alguem precisa ligar
  // para o cliente e combinar a hora. Este filtro e essa lista de ligacoes.
  // Sai da tela (com o telefone e o contador) quando a contagem chegar a zero.
  const [soDesconhecidos, setSoDesconhecidos] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid" | "grouped">("list");
  const [markerFilter, setMarkerFilter] = useState<Set<string>>(new Set());
  const [markerFilterOpen, setMarkerFilterOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const toggleGroupExpanded = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const [editing, setEditing] = useState<AddressBookRow | null>(null);
  const [confirmInativarId, setConfirmInativarId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [connectData, setConnectData] = useState<{
    rustdesk_id: string;
    // null = dispositivo privado e quem conecta não é admin: entra por aceite manual.
    password: string | null;
    deep_link: string;
    // Guardado pra resolver a plataforma no modal (aviso de acesso assistido).
    // Usamos o id do device, nao o rustdesk_id, pra casar sempre com a linha certa.
    deviceId: string;
    // Fase 1 dos anuncios: o slot 'free_start' so existe quando o atendimento
    // saiu do uso gratuito. Quem diz isso e o servidor (connect-device devolve
    // `source`), nao um palpite da tela.
    source: "free" | "credit" | "plan" | null;
  } | null>(null);
  const [copiadoConn, setCopiadoConn] = useState(false);
  // Clicou em "Abrir conexão": o Otto da janela passa de "pronto" para "atendendo".
  const [abrindoConexao, setAbrindoConexao] = useState(false);
  // Saldo esgotado (402 no_credits). Ate aqui isso era so um toast, que e o
  // formato errado pro momento de maior intencao de compra do fluxo inteiro.
  const [semSaldo, setSemSaldo] = useState(false);
  // Billing B1: oferta free x crédito (individual + tem os dois).
  const [choiceData, setChoiceData] = useState<{
    deviceId: string;
    free_remaining: number;
    credit_balance: number;
  } | null>(null);
  // Espera pela senha que a máquina ainda não reportou (instalação nova).
  const [aguardandoSenha, setAguardandoSenha] = useState<{
    deviceId: string;
    source?: "free" | "credit";
  } | null>(null);
  const [aguardoExpirou, setAguardoExpirou] = useState(false);
  // Ref (não estado): o loop de poll roda fora do render e precisa ler o valor atual
  // pra parar assim que o usuário fechar/cancelar a espera.
  const aguardoCancelado = useRef(false);
  const [confirmRedefinirId, setConfirmRedefinirId] = useState<string | null>(null);
  // Passo 2: "Definir senha desta máquina" (ver DefinirSenhaDialog).
  const [definirSenhaDe, setDefinirSenhaDe] = useState<AddressBookRow | null>(null);
  // Histórico de quem marcou/desmarcou o dispositivo como privado (ver HistoricoPrivadoDialog).
  const [historicoPrivadoDe, setHistoricoPrivadoDe] = useState<AddressBookRow | null>(null);
  const [observacoesDe, setObservacoesDe] = useState<AddressBookRow | null>(null);
  const [obsNoHover, setObsNoHover] = useObservacaoHover();
  const [redefinindoId, setRedefinindoId] = useState<string | null>(null);
  const [senhaRedefinida, setSenhaRedefinida] = useState<{
    rustdesk_id: string;
    password: string;
  } | null>(null);
  const [copiadoRedef, setCopiadoRedef] = useState(false);
  // Relogio p/ os countdowns da coluna Consumo (só tica quando ha atendimento ativo).
  const [now, setNow] = useState(() => Date.now());

  // Billing B1: connect em (até) 2 etapas. 1ª chamada sem `source`; se a conta
  // for individual e tiver free E crédito, o servidor responde needs_choice e
  // abrimos o modal — a 2ª chamada leva a fonte escolhida.
  // jaEsperou: esta chamada veio DEPOIS de uma espera pela senha do agente. Se ainda
  // vier 'aguardando_agente', não reinicia a espera (evita loop) — mostra o aviso.
  const doConnect = async (
    deviceId: string,
    source?: "free" | "credit",
    jaEsperou = false,
  ) => {
    setConnectingId(deviceId);
    try {
      const { data, error } = await supabase.functions.invoke<ConnectResult>(
        "connect-device",
        { body: source ? { device_id: deviceId, source } : { device_id: deviceId } },
      );
      if (error || data?.error) {
        const raw = error ? await invokeErrorMessage(error) : (data?.error ?? "");
        if (raw.includes("aguardando_agente")) {
          // A máquina já aplicou uma senha nela mesma e o reporte ao painel ainda não
          // chegou. Espera o reporte e abre o Conectar sozinha — não existe senha
          // válida a mostrar agora.
          setAguardandoSenha({ deviceId, source });
          if (jaEsperou) {
            setAguardoExpirou(true);
            return;
          }
          aguardoCancelado.current = false;
          setAguardoExpirou(false);
          void esperarSenhaDoAgente(deviceId, source);
        } else if (raw.includes("sem_senha_provisionada")) {
          toast.error(
            "Dispositivo sem senha provisionada. Provisione a senha antes de conectar.",
          );
        } else if (raw.includes("quota_exceeded")) {
          toast.error(
            "Limite de sessões simultâneas do plano atingido. Encerre uma sessão ativa para conectar em outro dispositivo.",
          );
        } else if (raw.includes("no_credits")) {
          // Uma tela, dois espacos: a oferta de credito e o CONTEUDO, e o espaco
          // do anunciante mora dentro dela. Empilhar anuncio de terceiro e depois
          // a oferta em duas janelas seriadas — duas confirmacoes pra uma acao —
          // e padrao de adware, e queima justamente este momento.
          setSemSaldo(true);
        } else if (raw.includes("billing_blocked")) {
          // Pagamento pendente, teste encerrado ou prazo para contratar encerrado.
          toast.error(
            "Conta bloqueada: a empresa está sem plano ativo. Regularize na aba Financeiro para voltar a conectar.",
          );
        } else if (raw.includes("usuarios_acima_do_plano")) {
          toast.error(
            "Acessos pausados: a empresa tem mais usuários ativos do que o plano permite. O administrador precisa escolher no painel quem continua.",
          );
        } else if (raw.includes("conta_inativa")) {
          toast.error("Empresa inativa. Fale com o suporte para reativar a conta.");
        } else if (raw.includes("fora_do_horario")) {
          // A tela achava que estava dentro (a virada caiu entre duas leituras). Relê
          // para o botão travar junto e para a mensagem dizer quando libera.
          const { data: atual } = await releHorarios();
          toast.error(textoForaDoHorario(perfil?.tenant_id ? atual?.get(perfil.tenant_id) : null));
        } else if (raw.includes("free_requires_individual")) {
          toast.error(
            "O acesso gratuito só vale para uma conexão por vez. Use um crédito para conexões simultâneas.",
          );
        } else if (raw.includes("device_inativo")) {
          toast.error("Dispositivo inativo. Reative-o para conectar.");
        } else {
          toast.error(raw || "Falha ao conectar");
        }
        return;
      }
      // Servidor pede escolha free x crédito (só na 1ª etapa).
      if (data?.needs_choice) {
        setChoiceData({
          deviceId,
          free_remaining: data.free_remaining ?? 0,
          credit_balance: data.credit_balance ?? 0,
        });
        return;
      }
      // Dispositivo privado: para técnico o servidor não manda a senha (só admin e
      // super_admin a veem). A conexão abre igual e entra por aceite manual na máquina.
      if (!data?.rustdesk_id || !data?.deep_link || (!data?.password && !data?.privado)) {
        toast.error("Resposta inválida do servidor");
        return;
      }
      setChoiceData(null);
      setConnectData({
        rustdesk_id: data.rustdesk_id,
        password: data.password ?? null,
        deep_link: data.deep_link,
        deviceId,
        source: data.source ?? null,
      });
      setCopiadoConn(false);
      setAbrindoConexao(false);
    } finally {
      setConnectingId(null);
    }
  };

  // Poll do probe até a máquina publicar a senha. Usa o probe (read-only) de
  // propósito: repetir o connect normal criaria e estornaria um atendimento a cada
  // 3s. Quando a senha aparece, segue o fluxo normal de conexão (billing incluso).
  const esperarSenhaDoAgente = async (
    deviceId: string,
    source?: "free" | "credit",
  ) => {
    const limite = Date.now() + AGUARDO_SENHA_MS;
    while (Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, AGUARDO_POLL_MS));
      if (aguardoCancelado.current) return;
      const { data } = await supabase.functions.invoke<ProbeResult>("connect-device", {
        body: { device_id: deviceId, probe: true },
      });
      if (aguardoCancelado.current) return;
      if (data?.has_secret) {
        setAguardandoSenha(null);
        await doConnect(deviceId, source, true);
        return;
      }
    }
    if (!aguardoCancelado.current) setAguardoExpirou(true);
  };

  const fecharAguardo = () => {
    aguardoCancelado.current = true;
    setAguardandoSenha(null);
    setAguardoExpirou(false);
  };

  const retomarAguardo = () => {
    if (!aguardandoSenha) return;
    aguardoCancelado.current = false;
    setAguardoExpirou(false);
    void esperarSenhaDoAgente(aguardandoSenha.deviceId, aguardandoSenha.source);
  };

  // Aviso obrigatorio de atualizacao (agente sem agent_version).
  //
  // POR QUE ELE NAO BLOQUEIA O ACESSO, e sim o INTERROMPE: para atualizar a
  // maquina o tecnico precisa entrar nela. Bloquear ate a atualizacao seria um
  // impasse — ninguem consegue atualizar, e o resultado pratico e o tecnico
  // desistir do AcessoFast e usar outra ferramenta, com a maquina velha ficando
  // velha para sempre.
  //
  // Entao: o passo e obrigatorio (nao da para conectar sem ver e confirmar), mas
  // a saida dele e ACESSAR JA LEVANDO a instrucao. A atualizacao acontece dentro
  // da sessao que este aviso liberou, e a maquina sai da lista sozinha quando
  // voltar a reportar versao.
  const [avisoAtualizacao, setAvisoAtualizacao] = useState<AddressBookRow | null>(null);
  const [comandoCopiado, setComandoCopiado] = useState(false);

  const copiarComandoAtualizacao = async () => {
    try {
      await navigator.clipboard.writeText(COMANDO_ATUALIZAR_AGENTE);
      setComandoCopiado(true);
      setTimeout(() => setComandoCopiado(false), 2500);
    } catch {
      // Sem permissao de area de transferencia o comando continua visivel e
      // selecionavel na tela — o caminho nao morre por causa do atalho.
      toast.error("Não consegui copiar. Selecione o comando e copie manualmente.");
    }
  };

  const handleConectar = (deviceId: string) => {
    const d = acharNaTela(queryClient, deviceId);
    // So Windows: o comando do aviso e PowerShell. O celular se atualiza pelo
    // proprio app (Play Store / APK), e um Android sem versao e APK antigo de
    // teste — mostrar um comando de PowerShell para ele so confundiria.
    if (d && !d.agent_version && !emInstalacao(d) && plataformaDe(d.os) === "windows") {
      setAvisoAtualizacao(d);
      return;
    }
    return doConnect(deviceId);
  };

  const seguirAposAviso = () => {
    const d = avisoAtualizacao;
    setAvisoAtualizacao(null);
    if (d) void doConnect(d.id);
  };

  const copiarSenhaConn = async () => {
    if (!connectData?.password) return;
    try {
      await navigator.clipboard.writeText(connectData.password);
      setCopiadoConn(true);
      setTimeout(() => setCopiadoConn(false), 2000);
    } catch {
      toast.error("Não foi possível copiar a senha");
    }
  };

  const handleRedefinirSenha = async (deviceId: string) => {
    setRedefinindoId(deviceId);
    try {
      const { data, error } = await supabase.functions.invoke<ProvisionResult>(
        "provision-device-secret",
        { body: { device_id: deviceId } },
      );
      if (error || data?.error) {
        const raw = error ? await invokeErrorMessage(error) : (data?.error ?? "");
        toast.error(raw || "Falha ao redefinir a senha");
        return;
      }
      if (!data?.rustdesk_id || !data?.password) {
        toast.error("Resposta inválida do servidor");
        return;
      }
      setSenhaRedefinida({ rustdesk_id: data.rustdesk_id, password: data.password });
      setCopiadoRedef(false);
    } finally {
      setRedefinindoId(null);
    }
  };

  const copiarSenhaRedef = async () => {
    if (!senhaRedefinida) return;
    try {
      await navigator.clipboard.writeText(senhaRedefinida.password);
      setCopiadoRedef(true);
      setTimeout(() => setCopiadoRedef(false), 2000);
    } catch {
      toast.error("Não foi possível copiar a senha");
    }
  };

  const { data: perfil } = useQuery({
    queryKey: ["meu_perfil"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("role, tenant_id")
        .eq("id", uid)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const podeAdicionar = !!perfil;
  const isSuper = perfil?.role === "super_admin";
  const podeInativar = perfil?.role === "super_admin" || perfil?.role === "admin";

  // Horario de acesso: fora do horario da empresa, o Conectar do tecnico trava. Quem
  // recusa de verdade e a connect-device; a tela so evita o clique que ja se sabe
  // perdido. Enquanto o perfil carrega, ninguem trava — melhor que piscar travado.
  const { data: horarios, refetch: releHorarios } = useHorarioAcesso();
  const isentoDoHorario = !perfil || PAPEIS_ISENTOS_DO_HORARIO.includes(perfil.role);
  const foraDoHorario = (tenantId: string | null) => {
    if (isentoDoHorario || !tenantId) return null;
    const s = horarios?.get(tenantId);
    return s?.fora ? s : null;
  };
  const empresaForaDoHorario = foraDoHorario(perfil?.tenant_id ?? null);

  const { data: tenants } = useQuery({
    queryKey: ["tenants_lista"],
    enabled: !!isSuper,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Busca, filtros e paginação rodam no banco (ver buscarPaginaDispositivos e a
  // migration 20261201190000): a tela recebe só a página que mostra. A RLS
  // recorta pela empresa de quem pede; o filtro de empresa é só do super_admin.
  //
  // As três consultas abaixo moram sob a chave "address_book": todo
  // invalidateQueries({ queryKey: ["address_book"] }) desta tela (salvar, inativar,
  // tempo real) refaz a página, os grupos e os números do topo de uma vez.
  //
  // refetchInterval: online/offline e o fim de "atendimento" de sessão que parou
  // de dar sinal sem fechar não geram evento que a tela escute — chegam por aqui.
  // 30 s sobra para a cadência do agente (3 min) e para a janela de 90 s do
  // atendimento. Aba escondida não pergunta.
  const filtros = useMemo<FiltrosDispositivos>(
    () => ({
      p_busca: buscaAplicada.trim() || undefined,
      p_empresa: isSuper && tenantFilter !== "all" ? tenantFilter : undefined,
      p_inativos: showInativos,
      p_so_favoritos: soFavoritos,
      p_so_desconhecidos: isSuper && soDesconhecidos,
      p_marcadores: markerFilter.size > 0 ? Array.from(markerFilter) : undefined,
    }),
    [buscaAplicada, isSuper, tenantFilter, showInativos, soFavoritos, soDesconhecidos, markerFilter],
  );

  // A página escolhida vale para os filtros e a visão em que foi escolhida: mudou
  // um deles, volta para a primeira — já neste render, sem pedir ao banco a página
  // 3 do filtro novo antes de voltar.
  const chaveFiltros = JSON.stringify([filtros, viewMode]);
  const [paginaEscolhida, setPaginaEscolhida] = useState({ chave: chaveFiltros, pagina: 0 });
  const pagina = paginaEscolhida.chave === chaveFiltros ? paginaEscolhida.pagina : 0;
  const setPagina = (p: number) => setPaginaEscolhida({ chave: chaveFiltros, pagina: p });

  const lista = useQuery({
    queryKey: ["address_book", "lista", filtros, pagina],
    enabled: viewMode !== "grouped",
    // Ao trocar de página, a anterior fica na tela até a nova chegar (sem piscar
    // o esqueleto a cada clique).
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    queryFn: () => buscarPaginaDispositivos(filtros, pagina * POR_PAGINA),
  });

  const gruposConsulta = useQuery({
    queryKey: ["address_book", "grupos", filtros, pagina],
    enabled: viewMode === "grouped",
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("grupos_dispositivos", {
        ...filtros,
        p_limite: POR_PAGINA,
        p_offset: pagina * POR_PAGINA,
      });
      if (error) throw error;
      const grupos = (data ?? []) as unknown as GrupoDispositivos[];
      return { grupos, total: Number(grupos[0]?.total ?? 0) };
    },
  });

  const resumoConsulta = useQuery({
    queryKey: ["address_book", "resumo", filtros.p_empresa ?? null],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        "resumo_dispositivos",
        filtros.p_empresa ? { p_empresa: filtros.p_empresa } : {},
      );
      if (error) throw error;
      return data as unknown as ResumoDispositivos;
    },
  });
  const resumo = resumoConsulta.data;

  // A página encolheu por baixo da tela (inativaram a última máquina dela, por
  // exemplo): volta uma página em vez de mostrar "nenhum encontrado".
  const paginaAtual = viewMode === "grouped" ? gruposConsulta.data : lista.data;
  useEffect(() => {
    if (!paginaAtual || pagina === 0) return;
    const vazia = "grupos" in paginaAtual ? paginaAtual.grupos.length === 0 : paginaAtual.linhas.length === 0;
    if (vazia) setPaginaEscolhida({ chave: chaveFiltros, pagina: Math.max(0, pagina - 1) });
  }, [paginaAtual, pagina, chaveFiltros]);

  const filtered = lista.data?.linhas ?? [];
  const totalEncontrado = viewMode === "grouped" ? (gruposConsulta.data?.total ?? 0) : (lista.data?.total ?? 0);
  const isLoading = viewMode === "grouped" ? gruposConsulta.isLoading : lista.isLoading;
  // Vazio "nenhum cadastrado" x "nenhum encontrado": enquanto o resumo não chega,
  // fica o segundo (não afirma que a empresa não tem computador).
  const cadastrados = resumo?.cadastrados ?? -1;

  // A consulta de sessões ativas saiu daqui: a view já responde "atendimento"
  // no status_presenca, com a mesma janela de 90s — que agora mora em
  // private.presenca_config e não mais escrita à mão neste arquivo.
  //
  // Some junto uma fonte de discordância que ninguém tinha notado: a lista, o
  // conjunto "online" e o de sessões vinham de TRÊS consultas em três
  // instantes, e podiam se contradizer na tela.

  // Billing: atendimentos abertos (janela ainda valida) por device -> coluna Consumo.
  const { data: atendimentosAtivos } = useQuery({
    queryKey: ["atendimentos_ativos"],
    enabled: !isSuper && !!perfil?.tenant_id,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select("address_book_id, source, hard_cap_at, window_expires_at")
        .is("ended_at", null)
        .gt("window_expires_at", new Date().toISOString());
      if (error) throw error;
      const map = new Map<string, AtendimentoAtivo>();
      for (const r of data ?? []) {
        if (!r.address_book_id) continue;
        // Se houver mais de um aberto p/ o mesmo device, fica o de menor prazo.
        const nova: AtendimentoAtivo = {
          source: r.source as AtendimentoAtivo["source"],
          hard_cap_at: r.hard_cap_at,
          window_expires_at: r.window_expires_at,
        };
        const atual = map.get(r.address_book_id);
        if (!atual || prazoAtendimento(nova) < prazoAtendimento(atual)) {
          map.set(r.address_book_id, nova);
        }
      }
      return map;
    },
  });

  // Billing: carteira do tenant (creditos + gratis hoje) + modo, p/ os cards.
  // Saldo soma o ledger no cliente (bounded p/ o volume atual; migrar p/ view/RPC
  // se crescer). daily_access: linha do dia (default cap 5).
  const { data: carteira } = useQuery({
    queryKey: ["billing_carteira", perfil?.tenant_id],
    enabled: !isSuper && !!perfil?.tenant_id,
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const tid = perfil!.tenant_id as string;
      const today = todaySP();
      const [tenantRes, creditsRes, dailyRes] = await Promise.all([
        supabase.from("tenants").select("billing_mode").eq("id", tid).single(),
        supabase.from("credit_ledger").select("credits").eq("tenant_id", tid),
        supabase
          .from("daily_access")
          .select("used, cap")
          .eq("tenant_id", tid)
          .eq("access_date", today)
          .maybeSingle(),
      ]);
      if (tenantRes.error) throw tenantRes.error;
      if (creditsRes.error) throw creditsRes.error;
      if (dailyRes.error) throw dailyRes.error;
      const credits = (creditsRes.data ?? []).reduce((sum, r) => sum + (r.credits ?? 0), 0);
      const cap = dailyRes.data?.cap ?? 5;
      const used = dailyRes.data?.used ?? 0;
      return {
        billingMode: tenantRes.data.billing_mode as "free" | "credits" | "plan",
        credits,
        freeRemaining: Math.max(0, cap - used),
        freeCap: cap,
      };
    },
  });

  // A consulta de "quem está online" também saiu: era ela que carregava a
  // janela de 7 minutos escrita no painel. A janela agora é do banco.

  const { data: favoritos } = useQuery({
    queryKey: ["favoritos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("device_favorites")
        .select("device_id");
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.device_id as string));
    },
  });

  const { data: markersList } = useQuery({
    queryKey: ["device_markers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("device_markers")
        .select("id, label, color")
        .order("label");
      if (error) throw error;
      return (data ?? []) as DeviceMarker[];
    },
  });

  const markersById = useMemo(() => {
    const map = new Map<string, DeviceMarker>();
    for (const m of markersList ?? []) map.set(m.id, m);
    return map;
  }, [markersList]);

  const { data: markersByDevice } = useQuery({
    queryKey: ["device_marker_assignments"],
    queryFn: async () => {
      // Em páginas: para o super_admin são as ligações de todas as empresas.
      const data = await buscarTodas((de, ate) =>
        supabase
          .from("device_marker_assignments")
          .select("device_id, marker_id")
          .order("device_id")
          .order("marker_id")
          .range(de, ate),
      );
      const map = new Map<string, string[]>();
      for (const row of data) {
        const list = map.get(row.device_id as string) ?? [];
        list.push(row.marker_id as string);
        map.set(row.device_id as string, list);
      }
      return map;
    },
  });

  const [gerenciarMarcadores, setGerenciarMarcadores] = useState(false);

  // Em quantas máquinas cada marcador está aplicado. É o número que a
  // confirmação de exclusão precisa mostrar: "remove de 14 dispositivos"
  // responde a pergunta que um "tem certeza?" genérico ignora.
  const usoPorMarcador = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const lista of markersByDevice?.values() ?? []) {
      for (const id of lista) contagem.set(id, (contagem.get(id) ?? 0) + 1);
    }
    return contagem;
  }, [markersByDevice]);

  // A busca e os filtros (favoritos, marcadores, empresa, inativos, agente
  // desconhecido) agora são aplicados no banco: ver private.dispositivos_filtrados.
  // A busca continua casando o ID pelos DÍGITOS ("307 871 329" acha 307871329) e
  // passou a ignorar acento e pontuação, como a busca de cliente.

  // Contagem por status_presenca, feita no banco (resumo_dispositivos), no escopo
  // do filtro de empresa. "sem status" tem número próprio: somadas dentro de
  // "offline", o chip dizia ~92 offline enquanto a lista mostrava 11 offline e 81
  // sem status. Inativo é cadastro, não presença: não entra em nenhum.
  const contagem = {
    online: resumo?.online ?? 0,
    offline: resumo?.offline ?? 0,
    atendimento: resumo?.atendimento ?? 0,
    semStatus: resumo?.sem_status ?? 0,
  };

  // TEMPORARIO (bootstrap da frota): quantas maquinas ainda nao reportam versao,
  // fora as recem-cadastradas (ainda instalando). Mesmo escopo dos contadores.
  const desconhecidos = resumo?.desconhecidos ?? 0;

  const toggleAtivoMutation = useMutation({
    mutationFn: async (vars: { id: string; ativar: boolean }) => {
      const { error } = await supabase.rpc("set_device_active", {
        p_device_id: vars.id,
        p_active: vars.ativar,
      });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.ativar ? "Dispositivo reativado" : "Dispositivo inativado");
      queryClient.invalidateQueries({ queryKey: ["address_book"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Dispositivo privado: técnico conecta sem senha (só aceite manual). Quem pode marcar
  // é admin da empresa ou super_admin — a guarda no banco confere de novo, porque a
  // política de UPDATE do address_book não olha papel.
  const privadoMutation = useMutation({
    mutationFn: async (vars: { id: string; privado: boolean }) => {
      const { error } = await supabase
        .from("address_book")
        .update({ privado: vars.privado })
        .eq("id", vars.id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      if (vars.privado) {
        toast.success("Dispositivo privado", {
          description:
            "Técnicos passam a conectar só com aceite manual. Se algum técnico já conhecia a senha, defina uma nova.",
        });
      } else {
        toast.success("Dispositivo deixou de ser privado");
      }
      queryClient.invalidateQueries({ queryKey: ["address_book"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Passo 2: quem pode definir a senha da máquina pelo painel. Em dispositivo privado,
  // só admin e super_admin — quem define a senha passa a conhecê-la. A edge
  // definir-senha-dispositivo aplica a mesma regra no servidor.
  const podeDefinirSenha = (d: AddressBookRow): boolean => {
    if (!perfil || !aceitaSenhaPeloPainel(d)) return false;
    if (d.privado) return perfil.role === "super_admin" || perfil.role === "admin";
    return ["super_admin", "admin", "head", "tech"].includes(perfil.role);
  };

  const toggleFavoritoMutation = useMutation({
    mutationFn: async (vars: { deviceId: string; favoritar: boolean }) => {
      if (vars.favoritar) {
        const { error } = await supabase
          .from("device_favorites")
          .upsert({ device_id: vars.deviceId }, { onConflict: "user_id,device_id", ignoreDuplicates: true });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("device_favorites")
          .delete()
          .eq("device_id", vars.deviceId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["favoritos"] });
      // "Só favoritos" filtra no banco: a máquina desmarcada tem de sair da página.
      if (soFavoritos) void queryClient.invalidateQueries({ queryKey: ["address_book"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Billing: cards + coluna Consumo só p/ tenant metrado (free/credits), nunca super/plano.
  const metered = !isSuper && (carteira?.billingMode === "free" || carteira?.billingMode === "credits");
  const showConsumo = metered;
  const atendCount = atendimentosAtivos?.size ?? 0;

  // Countdown ao vivo: tique de 1s só enquanto ha atendimento aberto.
  useEffect(() => {
    if (atendCount === 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [atendCount]);

  // Tempo real do que o operador fica olhando: "entrou em atendimento" aparecia
  // com ate 15-30s de atraso porque esta tela so repergunta em intervalo, mesmo
  // com o dado ja no banco ~3s depois do evento. Um parceiro reclamou disso.
  // Dashboard e Monitoramento ja assinavam postgres_changes; aqui faltava.
  //
  // NAO assinamos address_book de proposito, e a razao e de custo: aquela tabela
  // leva um UPDATE a cada sinal de presenca (~480/dia por maquina, ~160 maquinas
  // = ~77 mil eventos/dia). O Realtime cobra por mensagem ENTREGUE, entao isso
  // seria multiplicado por cada painel aberto — com 4 abas, ~9M/mes contra os 5M
  // do plano. Trocariamos um estouro de cota por outro.
  //
  // connection_logs e atendimentos mudam so quando existe sessao de verdade
  // (poucos milhares/dia no total), e sao justamente as duas que movem o status
  // de atendimento. Online/offline continua no refetch periodico, limitado pela
  // cadencia do presence do agente — e e isso que a conexao persistente resolve
  // quando chegar a vez dela.
  //
  // Passou a invalidar ["address_book"] e nao mais ["sessoes_ativas"]: o status
  // de atendimento agora vem dentro da propria linha, no status_presenca, entao
  // quem precisa ser refeito e a consulta da lista.
  //
  // Recarrega SÓ quando o evento muda o que a lista mostra (01/12/2026). Antes
  // qualquer evento de connection_logs recarregava a lista inteira — e cada
  // sessão aberta grava ali um sinal de vida (~77 por sessão, em média). Com 11
  // sessões abertas a lista do super_admin foi pedida 19 mil vezes em 24 h, com
  // pico de 72 por minuto. A regra agora:
  //   - sessão `active` numa máquina que a lista NÃO mostra em atendimento →
  //     recarrega. Vale para o INSERT e também para o 1º sinal de vida: a view
  //     só diz "atendimento" depois que last_heartbeat_at é preenchido, e ele
  //     nasce vazio. Daí em diante a lista já mostra atendimento e os sinais
  //     seguintes são ignorados;
  //   - sessão `ended` numa máquina que a lista mostra em atendimento →
  //     recarrega (a view confere se não sobrou outra sessão aberta);
  //   - o resto (sinal de vida repetido, DELETE da limpeza de retenção, máquina
  //     fora da lista) não recarrega. Ficou de fora algo? O refetchInterval da
  //     consulta acerta em até 30 s.
  // E eventos em sequência viram UMA recarga, 2 s depois do primeiro.
  //
  // Com a lista paginada (passo 2, mesmo dia), "a lista" é a página na tela e os
  // grupos abertos (acharNaTela). Os números do topo e os contadores dos grupos
  // contam máquinas que não estão na página, então têm regra própria: recarregam
  // (só eles, sem refazer a página) uma vez quando uma sessão aparece em
  // atendimento — o 1º evento dela com sinal de vida — e uma vez quando termina.
  useEffect(() => {
    type Sessao = {
      id?: string;
      address_book_id?: string | null;
      status?: string;
      last_heartbeat_at?: string | null;
    };
    // Sessões que este painel já contou como "em atendimento".
    const sessoesContadas = new Set<string>();
    let recargaMarcada: ReturnType<typeof setTimeout> | null = null;
    let recarregarPagina = false;
    const marcarRecarga = (pagina: boolean) => {
      recarregarPagina ||= pagina;
      if (recargaMarcada) return;
      recargaMarcada = setTimeout(() => {
        recargaMarcada = null;
        if (recarregarPagina) {
          queryClient.invalidateQueries({ queryKey: ["address_book"] });
        } else {
          queryClient.invalidateQueries({ queryKey: ["address_book", "resumo"] });
          queryClient.invalidateQueries({ queryKey: ["address_book", "grupos"] });
        }
        recarregarPagina = false;
      }, 2000);
    };
    const mudaOQueATelaMostra = (sessao: Sessao) => {
      if (!sessao.address_book_id) return false;
      const linha = acharNaTela(queryClient, sessao.address_book_id);
      if (!linha || linha.status_presenca === "inativo") return false;
      const mostraAtendimento = linha.status_presenca === "atendimento";
      if (sessao.status === "active") return !mostraAtendimento;
      if (sessao.status === "ended") return mostraAtendimento;
      return false;
    };
    const mudaOsNumeros = (sessao: Sessao) => {
      if (!sessao.id) return false;
      if (sessao.status === "active" && sessao.last_heartbeat_at && !sessoesContadas.has(sessao.id)) {
        sessoesContadas.add(sessao.id);
        return true;
      }
      if (sessao.status === "ended") {
        sessoesContadas.delete(sessao.id);
        return true;
      }
      return false;
    };

    const canal = supabase
      .channel("dispositivos_atendimento_rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "connection_logs" },
        (payload) => {
          // payload.new vem vazio ({}) no DELETE.
          const sessao = payload.new as Sessao;
          const pagina = mudaOQueATelaMostra(sessao);
          const numeros = mudaOsNumeros(sessao);
          if (pagina || numeros) marcarRecarga(pagina);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "atendimentos" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["atendimentos_ativos"] });
        },
      )
      .subscribe();
    return () => {
      if (recargaMarcada) clearTimeout(recargaMarcada);
      supabase.removeChannel(canal);
    };
  }, [queryClient]);

  const colCount = (isSuper ? 7 : 6) + (showConsumo ? 1 : 0);

  // Referencia de "em dia": a versao mais nova que a propria frota reporta.
  // Enquanto nao existe uma versao-alvo definida no servidor, a frota e o melhor
  // oraculo disponivel — se alguma maquina ja subiu o build novo, as que ficaram
  // atras dela estao comprovadamente desatualizadas.
  //
  // Por PLATAFORMA, nao global: o agente Windows e o embutido no APK Android sao
  // buildados por workflows e cadencias diferentes. Comparados no mesmo balde, o
  // Android (rebuildado bem menos) apareceria eternamente atrasado — alarme falso
  // que treinaria o operador a ignorar a coluna.
  //
  // Calculada no banco (resumo_dispositivos), sobre tudo o que a pessoa vê e não
  // só a página na tela: com a lista paginada, "o mais novo desta página" faria a
  // régua mudar ao trocar de página.
  const versoesMaisNovas = useMemo(() => {
    const max = new Map<string, string>();
    if (resumo?.versao_windows) max.set("windows", resumo.versao_windows);
    if (resumo?.versao_macos) max.set("macos", resumo.versao_macos);
    if (resumo?.versao_android) max.set("android", resumo.versao_android);
    return max;
  }, [resumo?.versao_windows, resumo?.versao_macos, resumo?.versao_android]);

  // Versao do agente de um device. Mostra so a data do build (o rotulo completo,
  // com sha, fica no title) e pinta de warning quem esta atras da sua plataforma.
  const agenteVersao = (d: AddressBookRow) => {
    const dt = dataDaVersao(d.agent_version);
    const ref = versoesMaisNovas.get(plataformaDe(d.os));
    const atrasada = !!dt && ref !== undefined && dt < ref;
    if ((!dt || atrasada) && emInstalacao(d)) {
      return (
        <span
          className="inline-flex items-center gap-1 text-muted-foreground"
          title={
            dt
              ? `Recém-cadastrado: ${d.agent_version} veio do instalador e está se atualizando sozinho.`
              : "Recém-cadastrado: aguardando o primeiro sinal do agente."
          }
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          instalando
        </span>
      );
    }
    if (!dt) {
      // Nao e so "nao sei a versao": esta maquina roda binario anterior a
      // 10/08/2026, que nao se atualiza sozinho. Desde 06/09 o servidor descarta
      // o presence dela (ver ignorar_presenca), entao ela TAMBEM nao tem mais
      // status — e o operador precisa saber que o "Offline" ao lado nao quer
      // dizer desligada, quer dizer sem telemetria.
      return (
        <span
          className="inline-flex items-center gap-1 text-warning"
          title={
            plataformaDe(d.os) === "android"
              ? "Versão antiga do app, anterior ao reporte de versão. Atualize o AcessoFast no celular."
              : plataformaDe(d.os) === "macos"
                ? "O agente do Mac ainda não informou a versão. Reinstale o AcessoFast no Mac se continuar assim."
                : "Versão anterior a 10/08/2026: não se atualiza sozinha e não reporta status. O computador continua acessível normalmente; reinstale o AcessoFast quando puder."
          }
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          desatualizado
        </span>
      );
    }
    return (
      <span
        className={`font-mono ${atrasada ? "text-warning" : "text-muted-foreground"}`}
        title={atrasada ? `${d.agent_version} — desatualizado (frota em ${ref})` : (d.agent_version ?? undefined)}
      >
        {dt}
      </span>
    );
  };

  // TEMPORARIO (bootstrap da frota): o telefone so aparece com o filtro
  // "Agente desconhecido" ligado. Fora dele a tela e inventario e o telefone e
  // ruido numa tabela ja cheia; dentro dele a tela vira lista de ligacoes a
  // fazer, e o numero e a unica coisa que falta para agir.
  const mostrarContato = isSuper && soDesconhecidos;

  const contatoTelefone = (phone: string | null | undefined) => {
    const digitos = (phone ?? "").replace(/\D/g, "");
    if (!digitos) {
      return <span className="text-[10px] text-muted-foreground/70 mt-1">sem telefone</span>;
    }
    // O banco guarda so DDD+numero (normalizarTelefone tira o 55), e o wa.me
    // exige DDI. Celular (11 digitos) vai para o WhatsApp; fixo vira tel:, que
    // e o que o aparelho do operador sabe fazer com ele.
    const celular = digitos.length === 11;
    return (
      <a
        href={celular ? `https://wa.me/55${digitos}` : `tel:+55${digitos}`}
        target={celular ? "_blank" : undefined}
        rel={celular ? "noreferrer" : undefined}
        onClick={(e) => e.stopPropagation()}
        className="mt-1 inline-flex w-fit items-center gap-1 text-[10px] text-primary tabular-nums hover:underline"
        title={celular ? "Abrir conversa no WhatsApp" : "Ligar"}
      >
        {celular ? <MessageCircle className="h-3 w-3" /> : <Phone className="h-3 w-3" />}
        {formatarTelefone(digitos) ?? digitos}
      </a>
    );
  };

  // Badge de consumo de um device (ou null se sem atendimento aberto).
  const consumoBadge = (deviceId: string) => {
    const a = atendimentosAtivos?.get(deviceId);
    if (!a) return null;
    // source 'plan' num tenant metrado = sessão de suporte (super_admin), não cobrada.
    if (a.source === "plan") {
      return (
        <Badge
          variant="outline"
          className="gap-1.5 text-muted-foreground"
          title="Sessão de suporte — não cobrada"
        >
          Suporte
        </Badge>
      );
    }
    const isFree = a.source === "free";
    const restante = fmtRestante(prazoAtendimento(a) - now);
    return (
      <Badge
        className={
          isFree
            ? "gap-1.5 bg-success/15 text-success border-success/30 hover:bg-success/15"
            : "gap-1.5 bg-primary/10 text-primary border-primary/30 hover:bg-primary/10"
        }
        title={isFree ? "Corte automático da sessão grátis" : "Reconexão sem custo até o fim da janela"}
      >
        {isFree ? "Grátis" : "Crédito"} · <span className="tabular-nums">{restante}</span>
      </Badge>
    );
  };

  const renderDeviceRow = (d: AddressBookRow, mostrarGrupo: boolean = true) => {
    // Vem pronto do banco. Ver migration 20260918120000.
    const status = d.status_presenca;
    const bloqueioHorario = foraDoHorario(d.tenant_id);
    const iconColor =
      status === "atendimento"
        ? "text-warning"
        : status === "online"
          ? "text-success"
          : "text-muted-foreground/40";

    return (
      <TableRow key={d.id}>
        <TableCell>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 shrink-0"
              title={favoritos?.has(d.id) ? "Remover dos favoritos" : "Adicionar aos favoritos"}
              onClick={() => toggleFavoritoMutation.mutate({ deviceId: d.id, favoritar: !favoritos?.has(d.id) })}
            >
              <Star className={`h-4 w-4 ${favoritos?.has(d.id) ? "fill-warning text-warning" : "text-muted-foreground"}`} />
            </Button>
            {isMobileOs(d.os) ? (
              <Smartphone className={`h-4 w-4 shrink-0 ${iconColor}`} />
            ) : (
              <Monitor className={`h-4 w-4 shrink-0 ${iconColor}`} />
            )}
            <div className="flex flex-col">
              <span className="font-medium flex items-center gap-1">
                {d.alias ?? "—"}
                {d.privado && (
                  <Lock className="h-3 w-3 text-muted-foreground" aria-label="Dispositivo privado" />
                )}
                <NotaObservacao
                  texto={d.observacoes}
                  hover={obsNoHover}
                  onAbrir={() => setObservacoesDe(d)}
                />
              </span>
              <span className="font-mono text-xs text-muted-foreground">{d.rustdesk_id}</span>
              {(() => {
                const ids = markersByDevice?.get(d.id) ?? [];
                if (ids.length === 0) return null;
                return (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {ids.map((mid) => {
                      const m = markersById.get(mid);
                      if (!m) return null;
                      return (
                        <Badge
                          key={mid}
                          variant="outline"
                          className={`text-[10px] px-1.5 py-0 ${markerClasses(m.color)}`}
                        >
                          {m.label}
                        </Badge>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </TableCell>
        {/* Agrupado por cliente a linha nao tem a celula Cliente — sem isto o
            telefone ficaria de fora justo na visao que junta as maquinas de quem
            a gente precisa ligar. */}
        {!mostrarGrupo && mostrarContato && (
          <TableCell>{contatoTelefone(d.cliente_telefone)}</TableCell>
        )}
        {mostrarGrupo && (
          <TableCell>
            {(() => {
              const nome = d.cliente_nome ?? d.device_group;
              const doc = formatarDocumento(d.cliente_documento, d.cliente_documento_tipo);
              if (!nome) return <span className="text-muted-foreground">—</span>;
              return (
                <div className="flex flex-col">
                  <Badge variant="secondary" className="w-fit">{nome}</Badge>
                  {doc && (
                    <span className="text-[10px] text-muted-foreground/70 mt-1 tabular-nums">{doc}</span>
                  )}
                  {mostrarContato && contatoTelefone(d.cliente_telefone)}
                </div>
              );
            })()}
          </TableCell>
        )}
        <TableCell className="text-xs text-muted-foreground">
          {d.os ?? "—"}
        </TableCell>
        <TableCell className="text-xs">{agenteVersao(d)}</TableCell>
        {isSuper && (
          <TableCell className="text-xs">
            {d.empresa_nome ?? <span className="text-muted-foreground">—</span>}
          </TableCell>
        )}
        <TableCell>
          {status === "inativo" ? (
            <Badge variant="secondary">Inativo</Badge>
          ) : status === "atendimento" ? (
            <Badge className="gap-1.5 bg-warning/15 text-warning border-warning/30 hover:bg-warning/15">
              <OttoMini estado="atendimento" className="-my-1 -ml-1 h-[18px] w-[18px]" />
              Em atendimento
            </Badge>
          ) : status === "online" ? (
            <Badge className="gap-1.5 bg-success/15 text-success border-success/30 hover:bg-success/15">
              <OttoMini estado="online" className="-my-1 -ml-1 h-[18px] w-[18px]" />
              Online
            </Badge>
          ) : status === "sem_status" ? (
            /* O servidor descarta o presence desta maquina, entao NAO sabemos se
               ela esta ligada. Dizer "Offline" seria afirmar o que nao se sabe, e
               mandaria o tecnico procurar defeito numa maquina que provavelmente
               esta funcionando. Quem decide isso e o banco, em v_dispositivo_status. */
            <Badge
              variant="outline"
              className="gap-1.5 text-warning border-warning/30"
              title={tituloSemStatus(d)}
            >
              <OttoMini estado="sem_status" className="-my-1 -ml-1 h-[18px] w-[18px]" />
              Sem status
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5 text-muted-foreground">
              <OttoMini estado="offline" className="-my-1 -ml-1 h-[18px] w-[18px]" />
              {d.last_online ? `Offline · ${tempoRelativo(d.last_online)}` : "Offline"}
            </Badge>
          )}
        </TableCell>
        {showConsumo && (
          <TableCell>
            {consumoBadge(d.id) ?? <span className="text-muted-foreground">—</span>}
          </TableCell>
        )}
        <TableCell className="text-right">
          <div className="flex items-center gap-1 justify-end">
            {/* O title fica no span: botao desabilitado nao recebe o mouse. */}
            <span title={bloqueioHorario ? textoForaDoHorario(bloqueioHorario) : undefined}>
              <Button
                size="sm"
                variant="default"
                disabled={connectingId === d.id || d.is_active === false || !!bloqueioHorario}
                onClick={() => handleConectar(d.id)}
              >
                {bloqueioHorario ? (
                  <Clock className="h-4 w-4 mr-2" />
                ) : connectingId === d.id ? (
                  <Otto estado="conectando" className="mr-1.5 w-5" />
                ) : (
                  <Monitor className="h-4 w-4 mr-2" />
                )}
                {connectingId === d.id
                  ? "Conectando..."
                  : bloqueioHorario
                    ? "Fora do horário"
                    : "Conectar"}
              </Button>
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" title="Mais ações">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => {
                    navigator.clipboard.writeText(d.rustdesk_id);
                    toast.success("ID copiado");
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copiar ID
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEditing(d)}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setObservacoesDe(d)}>
                  <StickyNote className="h-4 w-4 mr-2" />
                  {d.observacoes?.trim() ? "Observações" : "Adicionar observação"}
                </DropdownMenuItem>
                {(podeInativar || podeDefinirSenha(d)) && <DropdownMenuSeparator />}
                {podeDefinirSenha(d) && (
                  <DropdownMenuItem onClick={() => setDefinirSenhaDe(d)}>
                    <KeyRound className="h-4 w-4 mr-2" />
                    Definir senha desta máquina
                  </DropdownMenuItem>
                )}
                {podeInativar && !aceitaSenhaPeloPainel(d) && (
                  <DropdownMenuItem
                    onClick={() => setConfirmRedefinirId(d.id)}
                    disabled={redefinindoId === d.id}
                  >
                    <KeyRound className="h-4 w-4 mr-2" />
                    {redefinindoId === d.id ? "Redefinindo..." : "Redefinir senha"}
                  </DropdownMenuItem>
                )}
                {podeInativar && (
                  <DropdownMenuItem
                    onClick={() => privadoMutation.mutate({ id: d.id, privado: !d.privado })}
                    disabled={privadoMutation.isPending}
                  >
                    {d.privado ? <LockOpen className="h-4 w-4 mr-2" /> : <Lock className="h-4 w-4 mr-2" />}
                    {d.privado ? "Deixar de ser privado" : "Tornar privado"}
                  </DropdownMenuItem>
                )}
                {podeInativar && (
                  <DropdownMenuItem onClick={() => setHistoricoPrivadoDe(d)}>
                    <CalendarDays className="h-4 w-4 mr-2" />
                    Histórico de privacidade
                  </DropdownMenuItem>
                )}
                {podeInativar &&
                  (d.is_active ? (
                    <DropdownMenuItem
                      onClick={() => setConfirmInativarId(d.id)}
                      disabled={toggleAtivoMutation.isPending}
                      className="text-destructive focus:text-destructive"
                    >
                      <PowerOff className="h-4 w-4 mr-2" />
                      Inativar
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      onClick={() => toggleAtivoMutation.mutate({ id: d.id, ativar: true })}
                      disabled={toggleAtivoMutation.isPending}
                    >
                      <Power className="h-4 w-4 mr-2" />
                      Reativar
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TableCell>
      </TableRow>
    );
  };

  // Visão agrupada: os grupos (com os contadores) vêm prontos do banco, uma página
  // de 50 por vez, em ordem alfabética pt-BR e "Sem grupo" por último. Os
  // computadores de um grupo só são buscados quando ele é aberto
  // (DispositivosDoGrupo). Inativos não contam nos indicadores.
  const grupos = useMemo(
    () =>
      (gruposConsulta.data?.grupos ?? []).map((g) => ({
        key: g.chave,
        label: g.rotulo,
        total: Number(g.dispositivos),
        online: Number(g.online),
        atendimento: Number(g.atendimento),
        offline: Number(g.offline),
        ultimo: g.ultimo,
        document: g.documento,
        document_type: g.documento_tipo,
      })),
    [gruposConsulta.data],
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dispositivos</h1>
          <p className="text-sm text-muted-foreground">
            Endpoints AcessoFast cadastrados no address book do seu tenant.
          </p>
          {/* Uma frase so, no topo: sem ela o tecnico ve dezenas de botoes travados e
              nao sabe se e defeito, e a resposta que ele quer e quando volta. */}
          {empresaForaDoHorario && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-warning">
              <Clock className="h-4 w-4 shrink-0" aria-hidden />
              {textoForaDoHorario(empresaForaDoHorario)}
            </p>
          )}
        </div>

        {metered && carteira && (
          <Card>
            <CardContent className="flex items-stretch divide-x divide-border/60 p-0">
              {carteira.billingMode === "free" && (
                <div className="flex items-center gap-3 px-5 py-3">
                  <CalendarDays className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-xl font-semibold leading-none tabular-nums">
                      {carteira.freeRemaining}
                      <span className="text-sm font-normal text-muted-foreground">
                        /{carteira.freeCap}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">grátis hoje</p>
                    <p className="text-[10px] text-muted-foreground/70">renova à meia-noite</p>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 px-5 py-3">
                <Coins className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-xl font-semibold leading-none tabular-nums">
                    {carteira.credits}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">créditos</p>
                </div>
              </div>
              <div className="flex items-center gap-3 px-5 py-3">
                <Activity className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-xl font-semibold leading-none tabular-nums">{atendCount}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {atendCount === 1 ? "sessão ativa" : "sessões ativas"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Bloco único de operação: o estado do parque e os controles que agem
          sobre ele. Eram duas faixas empilhadas, cada uma com uma linha só de
          conteúdo e muita folga à direita — duas barras quase vazias custam
          mais altura do que informam. Juntas, a folga de uma acomoda a outra.

          A leitura é: quanto tem (contadores) | o que filtrar | como ver e agir.
          O tracinho separa o que é leitura do que é controle. */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-success" />
                <span className="text-lg font-semibold tabular-nums">{contagem.online}</span>
                <span className="text-sm text-muted-foreground">online</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-warning" />
                <span className="text-lg font-semibold tabular-nums">{contagem.atendimento}</span>
                <span className="text-sm text-muted-foreground">em atendimento</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                <span className="text-lg font-semibold tabular-nums">{contagem.offline}</span>
                <span className="text-sm text-muted-foreground">offline</span>
              </div>
              {/* Separado de "offline" porque não é a mesma afirmação: destas o
                  servidor descarta o sinal, então não se sabe se estão ligadas.
                  Somadas em offline, o chip dizia ~92 onde a lista mostrava 11. */}
              {contagem.semStatus > 0 && (
                <div
                  className="flex items-center gap-2"
                  title="O servidor descarta o sinal de presença destas máquinas. Podem estar ligadas — o AcessoFast continua acessando normalmente."
                >
                  <span className="h-2 w-2 rounded-full bg-warning/60" />
                  <span className="text-lg font-semibold tabular-nums">{contagem.semStatus}</span>
                  <span className="text-sm text-muted-foreground">sem status</span>
                </div>
              )}
            </div>

            <span aria-hidden className="mx-1 hidden h-6 w-px bg-border/60 xl:block" />
            {/* A busca é o item ELÁSTICO da barra, não um campo fixo.
                Com largura fixa a linha fechava com 13px de folga em 1900px
                (medido) — qualquer nome de empresa mais longo no filtro ao lado
                já jogava a barra para duas linhas, que é justamente o que
                juntar os blocos veio resolver. Elástica, ela cede espaço
                primeiro e o resto continua na mesma linha. */}
            <div className="relative min-w-[180px] max-w-[288px] flex-1">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Buscar por ID, alias, grupo ou CNPJ…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            {isSuper && (
              <Select value={tenantFilter} onValueChange={setTenantFilter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Empresa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as empresas</SelectItem>
                  {tenants?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div className="flex items-center gap-2 px-2">
              <Switch
                id="so-favoritos"
                checked={soFavoritos}
                onCheckedChange={setSoFavoritos}
              />
              <Label htmlFor="so-favoritos" className="text-xs text-muted-foreground flex items-center gap-1">
                <Star className="h-3 w-3" />
                Só favoritos
              </Label>
            </div>
            <div className="flex items-center gap-2 px-2">
              <Switch
                id="show-inativos"
                checked={showInativos}
                onCheckedChange={setShowInativos}
              />
              <Label htmlFor="show-inativos" className="text-xs text-muted-foreground">
                Mostrar inativos
              </Label>
            </div>
            <SwitchObservacaoHover hover={obsNoHover} onChange={setObsNoHover} />
            {/* TEMPORARIO — some daqui quando o contador zerar. Ver o comentario
                do estado soDesconhecidos e ATUALIZACAO-FROTA.md. */}
            {isSuper && (
              <div className="flex items-center gap-2 px-2">
                <Switch
                  id="so-desconhecidos"
                  checked={soDesconhecidos}
                  onCheckedChange={setSoDesconhecidos}
                />
                <Label
                  htmlFor="so-desconhecidos"
                  className="text-xs text-muted-foreground flex items-center gap-1"
                  title="Máquinas que nunca reportaram versão do agente — sem auto-update, elas só saem do atraso com uma sessão remota manual"
                >
                  <AlertTriangle className="h-3 w-3" />
                  Agente desconhecido
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                    {desconhecidos}
                  </Badge>
                </Label>
              </div>
            )}
            <Popover open={markerFilterOpen} onOpenChange={setMarkerFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Tag className="h-4 w-4" />
                  Marcadores
                  {markerFilter.size > 0 && (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                      {markerFilter.size}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-0" align="end">
                <Command>
                  <CommandInput placeholder="Buscar marcador…" />
                  <CommandList>
                    <CommandEmpty>Nenhum marcador encontrado.</CommandEmpty>
                    <CommandGroup>
                      {markersList?.map((m) => {
                        const selected = markerFilter.has(m.id);
                        return (
                          <CommandItem
                            key={m.id}
                            value={m.label}
                            onSelect={() => {
                              setMarkerFilter((prev) => {
                                const next = new Set(prev);
                                if (next.has(m.id)) next.delete(m.id);
                                else next.add(m.id);
                                return next;
                              });
                            }}
                          >
                            <span className={`mr-2 h-2 w-2 rounded-full ${markerDotClass(m.color)}`} />
                            <span className="flex-1 truncate">{m.label}</span>
                            {selected && <Check className="h-4 w-4" />}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                    <CommandGroup>
                      {markerFilter.size > 0 && (
                        <CommandItem
                          value="__limpar__"
                          onSelect={() => setMarkerFilter(new Set())}
                          className="text-muted-foreground"
                        >
                          <X className="h-4 w-4 mr-2" />
                          Limpar filtro
                        </CommandItem>
                      )}
                      {/* Gerenciar mora aqui, e não numa tela à parte, porque é
                          onde a pessoa percebe que o marcador está errado: ao
                          procurá-lo. */}
                      <CommandItem
                        value="__gerenciar__"
                        onSelect={() => {
                          setMarkerFilterOpen(false);
                          setGerenciarMarcadores(true);
                        }}
                        className="text-muted-foreground"
                      >
                        <Settings2 className="h-4 w-4 mr-2" />
                        Gerenciar marcadores
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <GerenciarMarcadoresDialog
              open={gerenciarMarcadores}
              onOpenChange={setGerenciarMarcadores}
              marcadores={markersList ?? []}
              uso={usoPorMarcador}
              onExcluido={(id) =>
                setMarkerFilter((prev) => {
                  if (!prev.has(id)) return prev;
                  const next = new Set(prev);
                  next.delete(id);
                  return next;
                })
              }
            />
            {/* Seletor de visão: botão de 36px com glifo de 20px.
                O glifo é maior do que a proporção usual pede porque num seletor
                sem rótulo ele é a única informação — e há um motivo concreto:
                `LayoutGrid` desenha quatro quadrados com vão entre eles; a 16px
                cada quadrado fica com ~5px e o ícone degrada para quatro
                pontinhos. A 20px os quadrados voltam a ler como quadrados.
                `shrink-0` no ícone não é enfeite: sem ele o SVG é item flexível
                e o navegador o espreme para caber na caixa de conteúdo, em
                silêncio. */}
            <div className="ml-auto flex items-center rounded-lg border border-border/60 p-0.5 gap-0.5">
              <Button
                size="icon"
                variant={viewMode === "list" ? "secondary" : "ghost"}
                className="h-9 w-9 [&_svg]:size-5 [&_svg]:shrink-0"
                title="Lista"
                onClick={() => setViewMode("list")}
              >
                <List />
              </Button>
              <Button
                size="icon"
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                className="h-9 w-9 [&_svg]:size-5 [&_svg]:shrink-0"
                title="Grade"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid />
              </Button>
              <Button
                size="icon"
                variant={viewMode === "grouped" ? "secondary" : "ghost"}
                className="h-9 w-9 [&_svg]:size-5 [&_svg]:shrink-0"
                title="Agrupar por grupo"
                onClick={() => setViewMode("grouped")}
              >
                <FolderTree />
              </Button>
            </div>
            {podeAdicionar && perfil && (
              <AdicionarDispositivoDialog
                role={perfil.role}
                tenantId={perfil.tenant_id}
              />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-primary" />
            Address book
          </CardTitle>
          <CardDescription>
            {isLoading
              ? "Carregando…"
              : viewMode === "grouped"
                ? `${totalEncontrado} grupo(s)`
                : `${totalEncontrado} dispositivo(s)`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {viewMode === "list" ? (
          <div className="rounded-md border border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Computador</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>SO</TableHead>
                  <TableHead>Agente</TableHead>
                  {isSuper && <TableHead>Empresa</TableHead>}
                  <TableHead>Status</TableHead>
                  {showConsumo && <TableHead>Consumo</TableHead>}
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: colCount }).map((_, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-4 w-24" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={colCount}>
                      <DispositivosVazio cadastrados={cadastrados} podeAdicionar={podeAdicionar} />
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading &&
                  filtered.map((d) => renderDeviceRow(d, true))}
              </TableBody>
            </Table>
          </div>
          ) : viewMode === "grid" ? (
            isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-56 w-full rounded-lg" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <DispositivosVazio cadastrados={cadastrados} podeAdicionar={podeAdicionar} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filtered.map((d) => {
                const status = d.status_presenca;
                const bloqueioHorario = foraDoHorario(d.tenant_id);
                const iconColor =
                  status === "atendimento"
                    ? "text-warning"
                    : status === "online"
                      ? "text-success"
                      : "text-muted-foreground/40";
                return (
                  <div key={d.id} className="rounded-lg border border-border/60 bg-muted/20 p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div className={`h-9 w-9 rounded-lg bg-muted/40 flex items-center justify-center ${iconColor}`}>
                        <Monitor className="h-5 w-5" />
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title={favoritos?.has(d.id) ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                        onClick={() => toggleFavoritoMutation.mutate({ deviceId: d.id, favoritar: !favoritos?.has(d.id) })}
                      >
                        <Star className={`h-4 w-4 ${favoritos?.has(d.id) ? "fill-warning text-warning" : "text-muted-foreground"}`} />
                      </Button>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-medium truncate flex items-center gap-1">
                        {d.alias ?? "—"}
                        {d.privado && (
                          <Lock className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="Dispositivo privado" />
                        )}
                        <NotaObservacao
                          texto={d.observacoes}
                          hover={obsNoHover}
                          onAbrir={() => setObservacoesDe(d)}
                        />
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">{d.rustdesk_id}</span>
                      <span className="text-[11px] text-muted-foreground mt-0.5">
                        Agente {agenteVersao(d)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {status === "inativo" ? (
                        <Badge variant="secondary">Inativo</Badge>
                      ) : status === "atendimento" ? (
                        <Badge className="gap-1.5 bg-warning/15 text-warning border-warning/30 hover:bg-warning/15">
                          <OttoMini estado="atendimento" className="-my-1 -ml-1 h-[18px] w-[18px]" />
                          Em atendimento
                        </Badge>
                      ) : status === "online" ? (
                        <Badge className="gap-1.5 bg-success/15 text-success border-success/30 hover:bg-success/15">
                          <OttoMini estado="online" className="-my-1 -ml-1 h-[18px] w-[18px]" />
                          Online
                        </Badge>
                      ) : status === "sem_status" ? (
                        <Badge
                          variant="outline"
                          className="gap-1.5 text-warning border-warning/30"
                          title={tituloSemStatus(d)}
                        >
                          <OttoMini estado="sem_status" className="-my-1 -ml-1 h-[18px] w-[18px]" />
                          Sem status
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1.5 text-muted-foreground">
                          <OttoMini estado="offline" className="-my-1 -ml-1 h-[18px] w-[18px]" />
                          {d.last_online ? `Offline · ${tempoRelativo(d.last_online)}` : "Offline"}
                        </Badge>
                      )}
                      {showConsumo && consumoBadge(d.id)}
                      {(() => {
                        const nome = d.cliente_nome ?? d.device_group;
                        return nome ? <Badge variant="secondary">{nome}</Badge> : null;
                      })()}
                      {(markersByDevice?.get(d.id) ?? []).map((mid) => {
                        const m = markersById.get(mid);
                        if (!m) return null;
                        return (
                          <Badge
                            key={mid}
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 ${markerClasses(m.color)}`}
                          >
                            {m.label}
                          </Badge>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs border-t border-border/60 pt-3">
                      <div className="flex flex-col">
                        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">SO</span>
                        <span className="text-muted-foreground">{d.os ?? "—"}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">CNPJ</span>
                        <span className="text-muted-foreground tabular-nums">
                          {formatarDocumento(d.cliente_documento, d.cliente_documento_tipo) ?? "—"}
                        </span>
                      </div>
                      {isSuper && (
                        <div className="flex flex-col col-span-2">
                          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Empresa</span>
                          <span className="text-muted-foreground">{d.empresa_nome ?? "—"}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 pt-1">
                      <span
                        className="flex flex-1"
                        title={bloqueioHorario ? textoForaDoHorario(bloqueioHorario) : undefined}
                      >
                        <Button
                          size="sm"
                          variant="default"
                          className="flex-1"
                          disabled={connectingId === d.id || d.is_active === false || !!bloqueioHorario}
                          onClick={() => handleConectar(d.id)}
                        >
                          {bloqueioHorario ? (
                            <Clock className="h-4 w-4 mr-2" />
                          ) : connectingId === d.id ? (
                            <Otto estado="conectando" className="mr-1.5 w-5" />
                          ) : (
                            <Monitor className="h-4 w-4 mr-2" />
                          )}
                          {connectingId === d.id
                            ? "Conectando..."
                            : bloqueioHorario
                              ? "Fora do horário"
                              : "Conectar"}
                        </Button>
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" title="Mais ações">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              navigator.clipboard.writeText(d.rustdesk_id);
                              toast.success("ID copiado");
                            }}
                          >
                            <Copy className="h-4 w-4 mr-2" />
                            Copiar ID
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setEditing(d)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setObservacoesDe(d)}>
                            <StickyNote className="h-4 w-4 mr-2" />
                            {d.observacoes?.trim() ? "Observações" : "Adicionar observação"}
                          </DropdownMenuItem>
                          {(podeInativar || podeDefinirSenha(d)) && <DropdownMenuSeparator />}
                          {podeDefinirSenha(d) && (
                            <DropdownMenuItem onClick={() => setDefinirSenhaDe(d)}>
                              <KeyRound className="h-4 w-4 mr-2" />
                              Definir senha desta máquina
                            </DropdownMenuItem>
                          )}
                          {podeInativar && !aceitaSenhaPeloPainel(d) && (
                            <DropdownMenuItem
                              onClick={() => setConfirmRedefinirId(d.id)}
                              disabled={redefinindoId === d.id}
                            >
                              <KeyRound className="h-4 w-4 mr-2" />
                              {redefinindoId === d.id ? "Redefinindo..." : "Redefinir senha"}
                            </DropdownMenuItem>
                          )}
                          {podeInativar && (
                            <DropdownMenuItem
                              onClick={() => privadoMutation.mutate({ id: d.id, privado: !d.privado })}
                              disabled={privadoMutation.isPending}
                            >
                              {d.privado ? <LockOpen className="h-4 w-4 mr-2" /> : <Lock className="h-4 w-4 mr-2" />}
                              {d.privado ? "Deixar de ser privado" : "Tornar privado"}
                            </DropdownMenuItem>
                          )}
                          {podeInativar && (
                            <DropdownMenuItem onClick={() => setHistoricoPrivadoDe(d)}>
                              <CalendarDays className="h-4 w-4 mr-2" />
                              Histórico de privacidade
                            </DropdownMenuItem>
                          )}
                          {podeInativar &&
                            (d.is_active ? (
                              <DropdownMenuItem
                                onClick={() => setConfirmInativarId(d.id)}
                                disabled={toggleAtivoMutation.isPending}
                                className="text-destructive focus:text-destructive"
                              >
                                <PowerOff className="h-4 w-4 mr-2" />
                                Inativar
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onClick={() => toggleAtivoMutation.mutate({ id: d.id, ativar: true })}
                                disabled={toggleAtivoMutation.isPending}
                              >
                                <Power className="h-4 w-4 mr-2" />
                                Reativar
                              </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          )
          ) : (
            isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-56 w-full rounded-lg" />
                ))}
              </div>
            ) : grupos.length === 0 ? (
              <DispositivosVazio cadastrados={cadastrados} podeAdicionar={podeAdicionar} />
            ) : (
              <div className="space-y-3">
                {grupos.map((g) => {
                  const aberto = expandedGroups.has(g.key);
                  return (
                    <div key={g.key} className="rounded-lg border border-border/60 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleGroupExpanded(g.key)}
                        className="w-full flex items-center gap-3 px-4 py-3 bg-muted/20 hover:bg-muted/40 transition-colors text-left"
                      >
                        {aberto ? (
                          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                        )}
                        <span className="font-medium">{g.label}</span>
                        {(() => {
                          const doc = formatarDocumento(g.document, g.document_type);
                          return doc ? (
                            <span className="text-[10px] text-muted-foreground/70 tabular-nums">{doc}</span>
                          ) : null;
                        })()}
                        <span className="text-xs text-muted-foreground">
                          {g.total} dispositivo{g.total === 1 ? "" : "s"}
                        </span>
                        <div className="flex items-center gap-3 ml-4">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-success" />
                            <span className="text-sm tabular-nums">{g.online}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-warning" />
                            <span className="text-sm tabular-nums">{g.atendimento}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                            <span className="text-sm tabular-nums">{g.offline}</span>
                          </div>
                        </div>
                        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                          últ. acesso: {g.ultimo ? new Date(g.ultimo).toLocaleString("pt-BR") : "nunca"}
                        </span>
                      </button>
                      {aberto && (
                        <div className="border-t border-border/60">
                          <Table>
                            <TableBody>
                              <DispositivosDoGrupo
                                chave={g.key}
                                filtros={filtros}
                                colunas={colCount}
                                renderLinha={(d) => renderDeviceRow(d, false)}
                              />
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
          {!isLoading && (
            <Paginacao
              pagina={pagina}
              total={totalEncontrado}
              rotulo={viewMode === "grouped" ? "grupos" : "dispositivos"}
              onMudar={setPagina}
            />
          )}
        </CardContent>
      </Card>

      {editing && (
        <EditarDispositivoDialog
          device={editing}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog
        open={confirmInativarId !== null}
        onOpenChange={(v) => {
          if (!v) setConfirmInativarId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Inativar dispositivo?</AlertDialogTitle>
            <AlertDialogDescription>
              O dispositivo ficará indisponível para novas conexões. Você pode reativá-lo
              depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmInativarId) {
                  toggleAtivoMutation.mutate({ id: confirmInativarId, ativar: false });
                  setConfirmInativarId(null);
                }
              }}
            >
              Inativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={connectData !== null}
        onOpenChange={(v) => {
          if (!v) {
            setConnectData(null);
            setCopiadoConn(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <Otto estado={abrindoConexao ? "atendendo" : "concluido"} className="w-14 shrink-0" />
              <div className="space-y-1.5 text-left">
                <DialogTitle>
                  {abrindoConexao ? "Abrindo o AcessoFast..." : "Pronto para conectar"}
                </DialogTitle>
                <DialogDescription>
                  {connectData?.password === null
                    ? "Ao abrir a conexão, quem está no computador precisa aceitar."
                    : "Ao abrir a conexão, o AcessoFast vai pedir a senha acima. Cole-a para conectar."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {connectData && (
            <div className="space-y-3">
              {isMobileOs(acharNaTela(queryClient, connectData.deviceId)?.os) && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <span className="font-medium text-warning">Dispositivo móvel.</span>{" "}
                  <span className="text-muted-foreground">
                    No Android a pessoa precisa aceitar o compartilhamento na tela do
                    aparelho — o acesso não é desassistido. Confirme que tem alguém junto
                    ao celular antes de conectar.
                  </span>
                </div>
              )}
              <div className="space-y-1">
                <Label>ID AcessoFast</Label>
                <Input readOnly value={connectData.rustdesk_id} className="font-mono text-xs" />
              </div>
              {connectData.password === null ? (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <span className="font-medium text-warning">Dispositivo privado.</span>{" "}
                  <span className="text-muted-foreground">
                    A senha deste computador fica só com o administrador. Abra a conexão e peça a
                    quem está na máquina para aceitar — ou solicite a senha ao administrador
                    responsável.
                  </span>
                </div>
              ) : (
                <div className="space-y-1">
                  <Label>Senha</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={connectData.password}
                      className="font-mono text-xs"
                    />
                    <Button type="button" size="sm" variant="outline" onClick={copiarSenhaConn}>
                      {copiadoConn ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span className="ml-1">{copiadoConn ? "Copiado" : "Copiar"}</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* Slot 'free_start'. Fica DEPOIS da credencial de proposito: o
                  tecnico veio pegar a senha, e ela nao pode ficar atras de nada.
                  Ainda assim e antes da sessao abrir — 'Abrir conexão' esta logo
                  abaixo — que e o momento que o desenho pedia. */}
              <AnuncioSlot placement="free_start" ativo={connectData.source === "free"} />
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConnectData(null);
                setCopiadoConn(false);
              }}
            >
              Fechar
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!connectData) return;
                setAbrindoConexao(true);
                window.location.href = connectData.deep_link;
              }}
            >
              <Monitor className="h-4 w-4 mr-2" />
              Abrir conexão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={aguardandoSenha !== null}
        onOpenChange={(v) => {
          if (!v) fecharAguardo();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {aguardoExpirou
                ? "O computador não publicou a senha"
                : "Preparando o primeiro acesso"}
            </DialogTitle>
            <DialogDescription>
              {aguardoExpirou
                ? "O computador definiu uma senha nele mesmo, mas não conseguiu enviá-la ao painel. Confirme que ele está online e espere mais um pouco. Se persistir, gere uma senha manual e aplique-a no AcessoFast da máquina."
                : "O computador está enviando a senha dele ao painel. Na primeira vez isso leva alguns segundos — a janela de conexão abre sozinha quando a senha chegar."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Otto estado={aguardoExpirou ? "aguardando" : "conectando"} className="w-12 shrink-0" />
            {!aguardoExpirou && "Aguardando o computador..."}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fecharAguardo}>
              {aguardoExpirou ? "Fechar" : "Cancelar"}
            </Button>
            {aguardoExpirou && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const id = aguardandoSenha?.deviceId ?? null;
                    fecharAguardo();
                    if (id) setConfirmRedefinirId(id);
                  }}
                >
                  <KeyRound className="h-4 w-4 mr-1" />
                  Gerar senha manual
                </Button>
                <Button type="button" onClick={retomarAguardo}>
                  Esperar mais
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={choiceData !== null}
        onOpenChange={(v) => {
          if (!v) setChoiceData(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Como deseja conectar?</DialogTitle>
            <DialogDescription>
              Esta é uma conexão individual. O acesso gratuito concede até 2 horas
              conectado; se o atendimento pode passar disso, use um crédito (sem esse limite).
            </DialogDescription>
          </DialogHeader>
          {choiceData && (
            <div className="grid gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={connectingId !== null || choiceData.free_remaining <= 0}
                onClick={() => doConnect(choiceData.deviceId, "free")}
              >
                Usar acesso gratuito ({choiceData.free_remaining} restantes hoje) · até 2h
              </Button>
              <Button
                type="button"
                disabled={connectingId !== null || choiceData.credit_balance <= 0}
                onClick={() => doConnect(choiceData.deviceId, "credit")}
              >
                Gastar 1 crédito ({choiceData.credit_balance} disponíveis) · sem limite de 2h
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setChoiceData(null)}>
              Cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Saldo esgotado (402 no_credits) — o desenho "uma tela, dois espacos".
          A oferta de credito e o conteudo principal; o espaco do anunciante
          entra DENTRO, abaixo, e some sozinho quando nao ha peca elegivel.
          Nenhuma campanha da casa recebe o placement 'exhausted', entao aqui
          nunca aparece oferta de credito dentro de oferta de credito — isso esta
          garantido nos dados (ad_campaigns.placements), nao num if desta tela. */}
      {/* Aviso obrigatorio: maquina com agente que nao se atualiza sozinho.
          Nao da para fechar no X nem clicando fora — a unica saida e um dos dois
          botoes, porque o ponto e que a informacao NAO passe batido. */}
      <Dialog
        open={avisoAtualizacao !== null}
        onOpenChange={(aberto) => { if (!aberto) setAvisoAtualizacao(null); }}
      >
        <DialogContent
          className="sm:max-w-lg"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
              Atualize o AcessoFast neste computador
            </DialogTitle>
            <DialogDescription className="pt-1">
              <strong className="text-foreground">
                {avisoAtualizacao?.alias || avisoAtualizacao?.rustdesk_id}
              </strong>{" "}
              está com uma versão antiga, que não se atualiza sozinha e não reporta
              status para o painel. O acesso funciona normalmente — o que falta é
              atualizar o programa.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border bg-muted/40 p-4 text-sm">
            <p className="font-medium mb-1">Já conectado, cole isto no PowerShell da máquina:</p>
            <p className="text-xs text-muted-foreground mb-3">
              Baixa e abre o instalador sozinho. Ele atualiza por cima — não precisa
              desinstalar nada, e a máquina não reinicia.
            </p>
            <div className="flex items-start gap-2">
              <code className="flex-1 min-w-0 rounded border bg-background p-2.5 font-mono text-[11px] leading-relaxed break-all">
                {COMANDO_ATUALIZAR_AGENTE}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5"
                onClick={copiarComandoAtualizacao}
              >
                {comandoCopiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {comandoCopiado ? "Copiado" : "Copiar"}
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Enquanto não for atualizada, ela aparece como “Sem status” na lista: o painel
            não consegue saber se está ligada.
          </p>

          {/* Um botao so, de proposito: nao ha "agora nao". O tecnico ja tem o
              comando copiado quando a sessao abre, entao a atualizacao e o
              caminho natural — nao um desvio que da para adiar. */}
          <DialogFooter>
            <Button onClick={seguirAposAviso} className="w-full sm:w-auto">
              Copiei o comando — conectar agora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={semSaldo} onOpenChange={setSemSaldo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Seus acessos de hoje acabaram</DialogTitle>
            <DialogDescription>
              Os acessos gratuitos do dia foram usados e não há créditos disponíveis. Com
              crédito o atendimento também deixa de ter o corte de 2 horas.
            </DialogDescription>
          </DialogHeader>
          <AnuncioSlot placement="exhausted" ativo={semSaldo} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSemSaldo(false)}>
              Agora não
            </Button>
            <Button
              type="button"
              onClick={() => {
                setSemSaldo(false);
                void navigate({ to: "/financeiro" });
              }}
            >
              <Coins className="mr-2 h-4 w-4" aria-hidden />
              Ver pacotes de crédito
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmRedefinirId !== null}
        onOpenChange={(v) => {
          if (!v) setConfirmRedefinirId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Redefinir senha de acesso?</AlertDialogTitle>
            <AlertDialogDescription>
              Uma nova senha permanente será gerada. A senha atual deixará de funcionar
              até você aplicá-la como senha permanente no computador. Continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmRedefinirId) {
                  const id = confirmRedefinirId;
                  setConfirmRedefinirId(null);
                  void handleRedefinirSenha(id);
                }
              }}
            >
              Redefinir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={senhaRedefinida !== null}
        onOpenChange={(v) => {
          if (!v) {
            setSenhaRedefinida(null);
            setCopiadoRedef(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova senha gerada</DialogTitle>
            <DialogDescription>
              Aplique esta senha como senha permanente (unattended) no client AcessoFast
              deste computador. A senha anterior não funciona mais.
            </DialogDescription>
          </DialogHeader>
          {senhaRedefinida && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>ID AcessoFast</Label>
                <Input readOnly value={senhaRedefinida.rustdesk_id} className="font-mono text-xs" />
              </div>
              <div className="space-y-1">
                <Label>Nova senha</Label>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={senhaRedefinida.password}
                    className="font-mono text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={copiarSenhaRedef}>
                    {copiadoRedef ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span className="ml-1">{copiadoRedef ? "Copiado" : "Copiar"}</span>
                  </Button>
                </div>
              </div>
              <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                Aplique esta senha como senha permanente (unattended) no client AcessoFast
                deste computador. A senha anterior não funciona mais.
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSenhaRedefinida(null);
                setCopiadoRedef(false);
              }}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DefinirSenhaDialog device={definirSenhaDe} onClose={() => setDefinirSenhaDe(null)} />
      <HistoricoPrivadoDialog device={historicoPrivadoDe} onClose={() => setHistoricoPrivadoDe(null)} />
      <ObservacoesDialog device={observacoesDe} onClose={() => setObservacoesDe(null)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Passo 2 do plano "Aposentar a Senha Rotativa" — senha própria da máquina.
//
// Diferente do "Redefinir senha" (provision-device-secret), que grava a senha no
// painel e manda alguém aplicar à mão: aqui a senha vira um PEDIDO, a máquina aplica
// sozinha no próximo sinal e só depois de ela confirmar o Conectar passa a entregar a
// nova. Até lá continua a antiga, que é a que a máquina tem.
//
// Canário: só super_admin (a edge definir-senha-dispositivo confere de novo), e só em
// computador cujo agente sabe aplicar. As duas constantes abaixo espelham a edge.
const VERSAO_SENHA_PELO_PAINEL = "2026.09.14";
const SENHA_PAINEL_RE = /^[A-Za-z0-9!@#$%*\-_=+.?]+$/;
const SENHA_PAINEL_POLL_MS = 5000;

function aceitaSenhaPeloPainel(d: AddressBookRow): boolean {
  return (
    d.is_active !== false &&
    !!d.agent_version &&
    d.agent_version >= VERSAO_SENHA_PELO_PAINEL &&
    !/^(android|ios)/i.test(d.os ?? "")
  );
}

function senhaPainelAceitavel(pw: string): boolean {
  return (
    pw.length >= 8 && pw.length <= 64 && SENHA_PAINEL_RE.test(pw) && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw)
  );
}

// Sugestão de senha: sem caracteres ambíguos (0 O 1 l I), porque alguém pode ter de
// ditá-la por telefone. Garante letra e dígito.
function gerarSenhaPainel(): string {
  const letras = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digitos = "23456789";
  const todos = letras + digitos;
  const buf = new Uint32Array(16);
  crypto.getRandomValues(buf);
  const chars = Array.from(buf, (n) => todos[n % todos.length]);
  chars[buf[0] % 8] = letras[buf[1] % letras.length];
  chars[8 + (buf[2] % 8)] = digitos[buf[3] % digitos.length];
  return chars.join("");
}

type EstadoSenhaPedida = "sem_pedido" | "pendente" | "expirado" | "aplicada" | "substituido";

type StatusSenhaPedida = {
  estado?: EstadoSenhaPedida;
  bloqueio?: string | null;
  pedido_id?: string | null;
  pedido_em?: string | null;
  expira_em?: string | null;
  senha_atualizada_em?: string | null;
  modo_efetivo?: string | null;
  agent_version?: string | null;
  last_online?: string | null;
  error?: string;
};

type PedidoSenha = { pedido_id: string; pedido_em: string; expira_em: string };

const MOTIVO_SEM_SENHA_PELO_PAINEL: Record<string, string> = {
  dispositivo_inativo: "O dispositivo está inativo.",
  sem_agente: "Este computador não tem o agente AcessoFast matriculado.",
  plataforma_movel: "Por enquanto só computadores Windows aplicam senha definida pelo painel.",
  agente_antigo:
    "O agente deste computador ainda não sabe aplicar senha definida pelo painel. Ele precisa estar numa versão de 14/09/2026 ou mais nova.",
  rotacao_ativa:
    "Este computador ainda troca a senha a cada sessão (modo de rotação session). A senha definida aqui seria substituída no próximo atendimento — passe o computador para install_only antes.",
  senha_invalida: "Senha fora da regra: 8 a 64 caracteres, com letra e número.",
  dispositivo_privado:
    "Dispositivo privado: só o administrador da empresa define a senha. Peça a ele, ou conecte com aceite na máquina.",
  forbidden: "Seu perfil não pode definir a senha de computadores.",
  device_nao_encontrado: "Computador não encontrado.",
};

function horaCurta(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DefinirSenhaDialog({ device, onClose }: { device: AddressBookRow | null; onClose: () => void }) {
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [pedido, setPedido] = useState<PedidoSenha | null>(null);
  const [status, setStatus] = useState<StatusSenhaPedida | null>(null);
  const deviceId = device?.id ?? null;

  const consultar = async (id: string, p: PedidoSenha | null) => {
    const { data, error } = await supabase.functions.invoke<StatusSenhaPedida>("definir-senha-dispositivo", {
      body: { device_id: id, acao: "status", pedido_id: p?.pedido_id, desde: p?.pedido_em },
    });
    if (error || data?.error) {
      const raw = error ? await invokeErrorMessage(error) : (data?.error ?? "");
      setStatus({ error: MOTIVO_SEM_SENHA_PELO_PAINEL[raw] ?? (raw || "Falha ao consultar") });
      return;
    }
    setStatus(data ?? null);
  };

  // Reabre limpo a cada máquina, e já pergunta se ela pode receber.
  useEffect(() => {
    setSenha("");
    setConfirma("");
    setMostrar(false);
    setPedido(null);
    setStatus(null);
    if (deviceId) void consultar(deviceId, null);
  }, [deviceId]);

  // Enquanto o pedido desta tela estiver pendente, acompanha até a máquina confirmar.
  const pendente = pedido !== null && (status?.estado ?? "pendente") === "pendente";
  useEffect(() => {
    if (!deviceId || !pedido || !pendente) return;
    const t = setInterval(() => void consultar(deviceId, pedido), SENHA_PAINEL_POLL_MS);
    return () => clearInterval(t);
  }, [deviceId, pedido, pendente]);

  const definir = async () => {
    if (!deviceId) return;
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke<PedidoSenha & { error?: string }>(
        "definir-senha-dispositivo",
        { body: { device_id: deviceId, acao: "definir", senha } },
      );
      if (error || data?.error || !data?.pedido_id) {
        const raw = error ? await invokeErrorMessage(error) : (data?.error ?? "");
        toast.error(MOTIVO_SEM_SENHA_PELO_PAINEL[raw] ?? (raw || "Falha ao definir a senha"));
        return;
      }
      const p = { pedido_id: data.pedido_id, pedido_em: data.pedido_em, expira_em: data.expira_em };
      setSenha("");
      setConfirma("");
      setPedido(p);
      setStatus((s) => ({ ...s, estado: "pendente", pedido_id: p.pedido_id, pedido_em: p.pedido_em, expira_em: p.expira_em }));
    } finally {
      setEnviando(false);
    }
  };

  const cancelar = async () => {
    if (!deviceId || !pedido) return;
    const { error } = await supabase.functions.invoke("definir-senha-dispositivo", {
      body: { device_id: deviceId, acao: "cancelar", pedido_id: pedido.pedido_id },
    });
    if (error) {
      toast.error((await invokeErrorMessage(error)) || "Falha ao cancelar");
      return;
    }
    // O agente pode ter aplicado entre o último poll e o cancelamento — quem diz é o status.
    await consultar(deviceId, pedido);
  };

  const bloqueio = status?.bloqueio ?? null;
  const senhaOk = senhaPainelAceitavel(senha);
  const confereOk = senha === confirma;
  const estado = status?.estado;

  return (
    <Dialog open={device !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Definir senha desta máquina
            {device?.privado && (
              <Badge variant="outline" className="text-[10px] font-normal gap-1">
                <Lock className="h-3 w-3" />
                privado
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {device?.alias ?? device?.rustdesk_id} · A máquina aplica a senha no próximo sinal dela (até 3 minutos,
            se estiver ligada). Até confirmar, o Conectar continua entregando a senha atual.
          </DialogDescription>
        </DialogHeader>

        {!pedido && (
          <div className="space-y-3">
            {status?.error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                {status.error}
              </div>
            )}
            {bloqueio && (
              <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                {MOTIVO_SEM_SENHA_PELO_PAINEL[bloqueio] ?? bloqueio}
              </div>
            )}
            {!bloqueio && estado === "pendente" && (
              <div className="rounded-md border p-3 text-xs text-muted-foreground">
                Já existe uma senha pedida em {horaCurta(status?.pedido_em)} esperando a máquina aplicar. Definir
                outra agora substitui aquele pedido.
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="senha-painel">Nova senha</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="senha-painel"
                  type={mostrar ? "text" : "password"}
                  autoComplete="new-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="font-mono text-xs"
                  disabled={!!bloqueio}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  title={mostrar ? "Ocultar" : "Mostrar"}
                  onClick={() => setMostrar((m) => !m)}
                >
                  {mostrar ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!!bloqueio}
                  onClick={() => {
                    const s = gerarSenhaPainel();
                    setSenha(s);
                    setConfirma(s);
                    setMostrar(true);
                  }}
                >
                  <RefreshCw className="h-4 w-4 mr-1" />
                  Gerar
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="senha-painel-confirma">Confirmar senha</Label>
              <Input
                id="senha-painel-confirma"
                type={mostrar ? "text" : "password"}
                autoComplete="new-password"
                value={confirma}
                onChange={(e) => setConfirma(e.target.value)}
                className="font-mono text-xs"
                disabled={!!bloqueio}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              8 a 64 caracteres, com letra e número. Símbolos aceitos: ! @ # $ % * - _ = + . ?
              {senha && !senhaOk && <span className="text-destructive"> · fora da regra</span>}
              {senhaOk && confirma && !confereOk && <span className="text-destructive"> · as senhas não conferem</span>}
            </p>
          </div>
        )}

        {pedido && (
          <div className="space-y-3 text-sm">
            {estado === "pendente" && (
              <div className="flex items-start gap-3 rounded-md border p-3">
                <Loader2 className="h-4 w-4 mt-0.5 animate-spin text-muted-foreground" />
                <div className="space-y-1">
                  <p>Aguardando a máquina aplicar a senha…</p>
                  <p className="text-xs text-muted-foreground">
                    Pedido em {horaCurta(pedido.pedido_em)} · expira em {horaCurta(pedido.expira_em)} · último sinal
                    da máquina {horaCurta(status?.last_online)}
                  </p>
                </div>
              </div>
            )}
            {estado === "aplicada" && (
              <div className="flex items-start gap-3 rounded-md border border-success/30 bg-success/10 p-3">
                <CheckCircle2 className="h-4 w-4 mt-0.5 text-success" />
                <p>
                  A máquina aplicou e confirmou a senha em {horaCurta(status?.senha_atualizada_em)}. O Conectar já
                  entrega a senha nova.
                </p>
              </div>
            )}
            {estado === "expirado" && (
              <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-warning">
                O pedido expirou sem a máquina aplicar. A senha atual continua valendo.
              </div>
            )}
            {estado === "substituido" && (
              <div className="rounded-md border p-3 text-muted-foreground">
                Outro pedido de senha substituiu este. A senha que vale é a do pedido mais novo.
              </div>
            )}
            {estado === "sem_pedido" && (
              <div className="rounded-md border p-3 text-muted-foreground">
                Pedido cancelado antes de a máquina aplicar. A senha atual continua valendo.
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {!pedido ? (
            <>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={!!bloqueio || !status || !!status.error || !senhaOk || !confereOk || enviando}
                onClick={() => void definir()}
              >
                <KeyRound className="h-4 w-4 mr-2" />
                {enviando ? "Enviando..." : "Definir senha"}
              </Button>
            </>
          ) : (
            <>
              {estado === "pendente" && (
                <Button type="button" variant="outline" onClick={() => void cancelar()}>
                  Cancelar pedido
                </Button>
              )}
              <Button type="button" onClick={onClose}>
                Fechar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Histórico do dispositivo privado: toda vez que alguém marcou ou desmarcou, com
// quem, com que papel e quando. Escrito por gatilho no banco — ninguém grava nele pela
// API. Só admin da empresa e super_admin leem (RLS).
const PAPEL_LEGIVEL: Record<string, string> = {
  super_admin: "super admin",
  admin: "admin",
  head: "head",
  tech: "técnico",
};

function HistoricoPrivadoDialog({ device, onClose }: { device: AddressBookRow | null; onClose: () => void }) {
  const { data: eventos, isLoading, error } = useQuery({
    queryKey: ["privado_historico", device?.id],
    enabled: device !== null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("dispositivo_privado_historico")
        .select("id, privado, alterado_em, alterado_por_email, alterado_por_papel, origem, observacao")
        .eq("device_id", device!.id)
        .order("alterado_em", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <Dialog open={device !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Histórico de privacidade</DialogTitle>
          <DialogDescription>
            {device?.alias ?? device?.rustdesk_id} · Cada vez que o computador foi marcado ou deixou de ser
            privado, do mais recente para o mais antigo.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] overflow-y-auto">
          {isLoading && <Skeleton className="h-16 w-full" />}
          {error && (
            <p className="text-sm text-destructive">Não foi possível carregar o histórico.</p>
          )}
          {!isLoading && !error && (eventos?.length ?? 0) === 0 && (
            <p className="text-sm text-muted-foreground">Este computador nunca foi marcado como privado.</p>
          )}
          <ol className="space-y-3">
            {eventos?.map((e) => (
              <li key={e.id} className="flex gap-3 rounded-md border p-3 text-sm">
                {e.privado ? (
                  <Lock className="h-4 w-4 mt-0.5 shrink-0 text-warning" />
                ) : (
                  <LockOpen className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                )}
                <div className="space-y-0.5 min-w-0">
                  <p className="font-medium">{e.privado ? "Tornado privado" : "Deixou de ser privado"}</p>
                  <p className="text-xs text-muted-foreground">
                    {horaCurta(e.alterado_em)} ·{" "}
                    {e.alterado_por_email
                      ? `${e.alterado_por_email}${e.alterado_por_papel ? ` (${PAPEL_LEGIVEL[e.alterado_por_papel] ?? e.alterado_por_papel})` : ""}`
                      : e.origem === "painel"
                        ? "autor não registrado"
                        : e.origem === "backend"
                          ? "sistema"
                          : "manutenção no banco"}
                  </p>
                  {e.observacao && <p className="text-xs text-muted-foreground italic">{e.observacao}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>

        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Lista vazia. Sem nenhum cadastro, o Otto acena e diz por onde começar; com
// cadastro, quem esvaziou a lista foi a busca ou algum filtro.
function DispositivosVazio({
  cadastrados,
  podeAdicionar,
}: {
  cadastrados: number;
  podeAdicionar: boolean;
}) {
  if (cadastrados === 0)
    return (
      <OttoVazio estado="ola" titulo="Nenhum dispositivo cadastrado ainda.">
        {podeAdicionar
          ? "Instale o AcessoFast no computador e use “Adicionar dispositivo” com o ID que aparece nele."
          : "Quando um computador for cadastrado, ele aparece aqui."}
      </OttoVazio>
    );
  return (
    <OttoVazio estado="aguardando" titulo="Nenhum dispositivo encontrado.">
      Confira a busca e os filtros.
    </OttoVazio>
  );
}

function AdicionarDispositivoDialog({
  role,
  tenantId,
}: {
  role: string;
  tenantId: string | null;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  // "Adicionar um computador", no ajudante do Otto (topo), abre esta janela.
  useAtenderPedido("adicionar-dispositivo", () => setOpen(true));
  const [rustdeskId, setRustdeskId] = useState("");
  const [alias, setAlias] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [tenantSelecionado, setTenantSelecionado] = useState<string>("");
  const [clienteId, setClienteId] = useState<string>("");
  const [clienteNome, setClienteNome] = useState<string>("");
  const [clienteOpen, setClienteOpen] = useState(false);
  const [criandoCliente, setCriandoCliente] = useState(false);
  const [novoClienteNome, setNovoClienteNome] = useState("");
  const [novoClienteDoc, setNovoClienteDoc] = useState("");
  const [novoClienteObs, setNovoClienteObs] = useState("");
  const [salvandoCliente, setSalvandoCliente] = useState(false);
  const [marcadoresSel, setMarcadoresSel] = useState<Set<string>>(new Set());
  const [marcadoresOpen, setMarcadoresOpen] = useState(false);
  const [marcadorBusca, setMarcadorBusca] = useState("");

  const isSuper = role === "super_admin";
  const effectiveTenant = isSuper ? tenantSelecionado : tenantId;

  // Conta suspensa ou inativa não adiciona computador novo. Quem barra de verdade é o
  // servidor (gatilho no address_book); isto só explica antes de preencher o formulário.
  const { data: motivoBloqueio } = useQuery({
    queryKey: ["conta_bloqueada", tenantId],
    enabled: !isSuper && !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("billing_status, is_active")
        .eq("id", tenantId as string)
        .maybeSingle();
      if (error) throw error;
      if (data?.is_active === false) return "conta_inativa";
      return data?.billing_status === "suspended" ? "billing_blocked" : null;
    },
  });

  const { data: tenants } = useQuery({
    queryKey: ["tenants_lista"],
    enabled: isSuper,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Escolha de cliente: busca no banco enquanto a pessoa digita (useBuscaClientes),
  // e só com a caixa aberta.
  const [buscaCliente, setBuscaCliente] = useState("");
  const buscaClientes = useBuscaClientes({
    empresa: effectiveTenant,
    termo: buscaCliente,
    habilitado: !!effectiveTenant && clienteOpen,
  });

  const { data: markersLista } = useQuery({
    queryKey: ["markers_lista", effectiveTenant],
    enabled: !!effectiveTenant,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("device_markers")
        .select("id, label, color")
        .eq("tenant_id", effectiveTenant as string)
        .order("label");
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; label: string; color: string | null }>;
    },
  });

  const criarMarcadorInline = async (label: string) => {
    const trimmed = label.trim();
    if (!trimmed || !effectiveTenant) return;
    const color = pickMarkerColor(trimmed);
    const { data, error } = await supabase
      .from("device_markers")
      .insert({ tenant_id: effectiveTenant, label: trimmed, color })
      .select("id")
      .single();
    let markerId: string | null = data?.id ?? null;
    if (error) {
      if ((error as { code?: string }).code === "23505") {
        const { data: existente } = await supabase
          .from("device_markers")
          .select("id")
          .eq("tenant_id", effectiveTenant)
          .ilike("label", trimmed)
          .maybeSingle();
        markerId = existente?.id ?? null;
      } else {
        toast.error(error.message ?? "Falha ao criar marcador");
        return;
      }
    }
    if (!markerId) return;
    setMarcadoresSel((prev) => {
      const next = new Set(prev);
      next.add(markerId!);
      return next;
    });
    setMarcadorBusca("");
    await queryClient.invalidateQueries({ queryKey: ["markers_lista", effectiveTenant] });
  };

  const resetForm = () => {
    setRustdeskId("");
    setAlias("");
    setObservacoes("");
    setTenantSelecionado("");
    setClienteId("");
    setClienteNome("");
    setClienteOpen(false);
    setCriandoCliente(false);
    setNovoClienteNome("");
    setNovoClienteDoc("");
    setNovoClienteObs("");
    setMarcadoresSel(new Set());
    setMarcadoresOpen(false);
    setMarcadorBusca("");
  };

  const criarCliente = async () => {
    if (!effectiveTenant) {
      toast.error("Selecione um tenant antes de criar o cliente");
      return;
    }
    const nome = novoClienteNome.trim();
    if (!nome) {
      toast.error("Informe o nome do cliente");
      return;
    }
    const digitos = novoClienteDoc.replace(/\D/g, "");
    let document: string | null = null;
    let document_type: "cnpj" | "cpf" | null = null;
    if (digitos.length === 14) {
      document = digitos;
      document_type = "cnpj";
    } else if (digitos.length === 11) {
      document = digitos;
      document_type = "cpf";
    } else if (digitos.length !== 0) {
      toast.error("Informe CNPJ (14) ou CPF (11) dígitos");
      return;
    }
    setSalvandoCliente(true);
    try {
      const { data, error } = await supabase
        .from("clients")
        .insert({
          tenant_id: effectiveTenant,
          name: nome,
          document,
          document_type,
          observacoes: novoClienteObs.trim() || null,
        })
        .select("id, name, document, document_type")
        .single();
      if (error) {
        // violação de unicidade de nome — busca o existente
        if ((error as { code?: string }).code === "23505") {
          const { data: existente, error: eErr } = await supabase
            .from("clients")
            .select("id, name, document, document_type")
            .eq("tenant_id", effectiveTenant)
            .ilike("name", nome)
            .maybeSingle();
          if (eErr || !existente) throw error;
          await queryClient.invalidateQueries({ queryKey: ["clients_lista", effectiveTenant] });
          setClienteId(existente.id);
          setClienteNome(existente.name);
          setCriandoCliente(false);
          setNovoClienteNome("");
          setNovoClienteDoc("");
          setNovoClienteObs("");
          setClienteOpen(false);
          toast.success("Cliente já existia — selecionado");
          return;
        }
        throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["clients_lista", effectiveTenant] });
      setClienteId(data.id);
      setClienteNome(data.name);
      setCriandoCliente(false);
      setNovoClienteNome("");
      setNovoClienteDoc("");
      setNovoClienteObs("");
      setClienteOpen(false);
      toast.success("Cliente criado");
    } catch (err) {
      toast.error((err as Error).message ?? "Falha ao criar cliente");
    } finally {
      setSalvandoCliente(false);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const normalizado = rustdeskId.replace(/\D/g, "");
      if (!normalizado) throw new Error("Informe um Rustdesk ID válido (somente dígitos)");

      const body: Record<string, unknown> = {
        rustdesk_id: normalizado,
        alias: alias.trim() || null,
      };
      if (isSuper) {
        if (!tenantSelecionado) throw new Error("Selecione um tenant");
        body.tenant_id = tenantSelecionado;
      }

      const { data, error } = await supabase.functions.invoke<AdoptResult>(
        "adopt-device",
        { body },
      );

      if (error || data?.error) {
        const raw = error ? await invokeErrorMessage(error) : (data?.error ?? "");
        const bloqueio = mensagemContaBloqueada(raw);
        if (bloqueio) throw new Error(bloqueio);
        if (raw.includes("no_pending_claim")) {
          throw new Error(await mensagemSemPedidoDeCadastro(normalizado));
        }
        if (raw.includes("rustdesk_id_invalido")) {
          throw new Error("Rustdesk ID inválido — informe de 6 a 12 dígitos.");
        }
        throw new Error(raw || "Falha ao adotar dispositivo");
      }
      const adopted = data ?? {};
      let cadastroFalhou = false;
      let marcadoresFalhou = false;
      if (adopted.was_inserted && adopted.device_id) {
        // Cliente e nota no MESMO update: o adopt-device nao conhece nenhum
        // dos dois (e o endpoint que o agente tambem usa), e duas idas ao
        // banco aqui so dobrariam a chance de meia-gravacao. O update agora
        // acontece tambem quando SO ha nota — antes ele dependia de cliente.
        const patch: {
          client_id?: string;
          device_group?: string;
          observacoes?: string;
        } = {};
        if (clienteId && clienteNome) {
          patch.client_id = clienteId;
          patch.device_group = clienteNome;
        }
        if (observacoes.trim()) patch.observacoes = observacoes.trim();
        if (Object.keys(patch).length > 0) {
          const { error: gErr } = await supabase
            .from("address_book")
            .update(patch)
            .eq("id", adopted.device_id);
          if (gErr) cadastroFalhou = true;
        }
        if (marcadoresSel.size > 0 && effectiveTenant) {
          const rows = [...marcadoresSel].map((marker_id) => ({
            tenant_id: effectiveTenant,
            device_id: adopted.device_id!,
            marker_id,
          }));
          const { error: mErr } = await supabase
            .from("device_marker_assignments")
            .insert(rows);
          if (mErr) marcadoresFalhou = true;
        }
      }
      return { ...adopted, cadastroFalhou, marcadoresFalhou };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["address_book"] });
      queryClient.invalidateQueries({ queryKey: ["clients_lista", effectiveTenant] });
      queryClient.invalidateQueries({ queryKey: ["device_marker_assignments"] });
      if (data.cadastroFalhou) {
        toast.warning(
          "Dispositivo adotado, mas não consegui gravar cliente/observações — ajuste pelo Editar.",
        );
      }
      if (data.marcadoresFalhou) {
        toast.warning(
          "Dispositivo adotado, mas não consegui aplicar os marcadores — ajuste pelo Editar.",
        );
      }
      if (data.was_inserted) {
        // A senha NÃO é mais gerada aqui: quem define a senha é o próprio
        // computador, que aplica nele mesmo e envia ao painel em seguida. O
        // Conectar espera esse envio, então não há nada a copiar nesta tela.
        toast.success(
          "Computador adotado. Ele vai enviar a senha em alguns segundos — use Conectar.",
        );
      } else {
        toast.success("Computador reconectado — já estava cadastrado, agente atualizado.");
      }
      setOpen(false);
      resetForm();
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  if (motivoBloqueio) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm" data-tour="add-device">
            <Plus className="h-4 w-4 mr-1" />
            Adicionar dispositivo
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Não é possível adicionar computadores agora</DialogTitle>
            <DialogDescription>{mensagemContaBloqueada(motivoBloqueio)}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) resetForm();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" data-tour="add-device">
          <Plus className="h-4 w-4 mr-1" />
          Adicionar dispositivo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar dispositivo</DialogTitle>
          <DialogDescription>
            Digite o ID que aparece no AcessoFast do computador do cliente. O computador
            precisa ter o AcessoFast instalado e estar online — o ID aparece na tela do
            programa.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="dev-rustdesk-id">AcessoFast ID *</Label>
            <Input
              id="dev-rustdesk-id"
              value={rustdeskId}
              onChange={(e) => setRustdeskId(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dev-alias">Alias</Label>
            <Input
              id="dev-alias"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dev-obs">Observações</Label>
            <Textarea
              id="dev-obs"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={3}
              placeholder="Ex.: caixa do fundo, do lado do servidor."
            />
          </div>
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Popover open={clienteOpen} onOpenChange={(v) => {
              setClienteOpen(v);
              if (!v) {
                setCriandoCliente(false);
                setBuscaCliente("");
              }
            }}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  disabled={!effectiveTenant}
                  className="w-full justify-between font-normal"
                >
                  {/* O nome vem do estado (gravado ao escolher ou criar): a busca
                      só traz os 20 primeiros, e o escolhido pode não estar neles. */}
                  <span className={clienteId ? "" : "text-muted-foreground"}>
                    {clienteId
                      ? clienteNome
                      : effectiveTenant
                        ? "Sem cliente — selecionar ou criar"
                        : "Selecione um tenant primeiro"}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                {criandoCliente ? (
                  <div className="p-3 space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="novo-cliente-nome" className="text-xs">Nome *</Label>
                      <Input
                        id="novo-cliente-nome"
                        value={novoClienteNome}
                        onChange={(e) => setNovoClienteNome(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="novo-cliente-doc" className="text-xs">CNPJ ou CPF</Label>
                      <Input
                        id="novo-cliente-doc"
                        value={novoClienteDoc}
                        onChange={(e) => setNovoClienteDoc(e.target.value)}
                        placeholder="Somente dígitos"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="novo-cliente-obs" className="text-xs">Observações</Label>
                      <Textarea
                        id="novo-cliente-obs"
                        value={novoClienteObs}
                        onChange={(e) => setNovoClienteObs(e.target.value)}
                        rows={2}
                        placeholder="Ex.: falar com a Marta."
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setCriandoCliente(false);
                          setNovoClienteNome("");
                          setNovoClienteDoc("");
                          setNovoClienteObs("");
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={salvandoCliente}
                        onClick={criarCliente}
                      >
                        {salvandoCliente ? "Salvando…" : "Salvar cliente"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Command shouldFilter={false}>
                    {/* shouldFilter={false}: quem filtra é o banco (useBuscaClientes),
                        que ignora acento e pontuação e acha pelo CNPJ/CPF. */}
                    <CommandInput
                      placeholder="Buscar por nome ou CNPJ/CPF…"
                      value={buscaCliente}
                      onValueChange={setBuscaCliente}
                    />
                    <CommandList>
                      <CommandGroup>
                        {!buscaCliente.trim() && (
                          <CommandItem
                            value="__sem_cliente__"
                            onSelect={() => {
                              setClienteId("");
                              setClienteNome("");
                              setClienteOpen(false);
                            }}
                          >
                            <span className="text-muted-foreground">Sem cliente</span>
                            {clienteId === "" && <Check className="ml-auto h-4 w-4" />}
                          </CommandItem>
                        )}
                        {buscaClientes.isLoading && (
                          <div className="px-2 py-3 text-sm text-muted-foreground">Buscando…</div>
                        )}
                        {buscaCliente.trim() !== "" && buscaClientes.data?.clientes.length === 0 && (
                          <div className="px-2 py-3 text-sm text-muted-foreground">
                            Nenhum cliente encontrado.
                          </div>
                        )}
                        {(buscaClientes.data?.clientes ?? []).map((c) => (
                          <CommandItem
                            key={c.id}
                            value={c.id}
                            onSelect={() => {
                              setClienteId(c.id);
                              setClienteNome(c.name);
                              setClienteOpen(false);
                            }}
                          >
                            <span className="truncate">{c.name}</span>
                            {c.document && (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {formatarDocumento(c.document, c.document_type)}
                              </span>
                            )}
                            {c.id === clienteId && <Check className="ml-auto h-4 w-4" />}
                          </CommandItem>
                        ))}
                        {buscaClientes.data &&
                          buscaClientes.data.total > buscaClientes.data.clientes.length && (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground">
                              Mostrando {buscaClientes.data.clientes.length} de{" "}
                              {buscaClientes.data.total}. Digite para achar os outros.
                            </div>
                          )}
                      </CommandGroup>
                      <CommandGroup>
                        <CommandItem
                          value="__criar_cliente__"
                          onSelect={() => setCriandoCliente(true)}
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          Criar cliente
                        </CommandItem>
                      </CommandGroup>
                    </CommandList>
                  </Command>
                )}
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-2">
            <Label>Marcadores</Label>
            <Popover open={marcadoresOpen} onOpenChange={setMarcadoresOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  disabled={!effectiveTenant}
                  className="w-full justify-between font-normal h-auto min-h-10 py-2"
                >
                  {marcadoresSel.size === 0 ? (
                    <span className="text-muted-foreground">
                      {effectiveTenant ? "Sem marcadores" : "Selecione um tenant primeiro"}
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {(markersLista ?? [])
                        .filter((m) => marcadoresSel.has(m.id))
                        .map((m) => (
                          <Badge
                            key={m.id}
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 ${markerClasses(m.color)}`}
                          >
                            {m.label}
                          </Badge>
                        ))}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                <Command>
                  <CommandInput
                    placeholder="Buscar ou criar marcador…"
                    value={marcadorBusca}
                    onValueChange={setMarcadorBusca}
                  />
                  <CommandList>
                    <CommandEmpty>Nenhum marcador.</CommandEmpty>
                    <CommandGroup>
                      {(markersLista ?? []).map((m) => {
                        const ativo = marcadoresSel.has(m.id);
                        return (
                          <CommandItem
                            key={m.id}
                            value={m.label}
                            onSelect={() => {
                              setMarcadoresSel((prev) => {
                                const next = new Set(prev);
                                if (next.has(m.id)) next.delete(m.id);
                                else next.add(m.id);
                                return next;
                              });
                            }}
                          >
                            <span className={`mr-2 h-2.5 w-2.5 rounded-full ${markerDotClass(m.color)}`} />
                            {m.label}
                            {ativo && <Check className="ml-auto h-4 w-4" />}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                    {marcadorBusca.trim() &&
                      !(markersLista ?? []).some(
                        (m) => m.label.toLowerCase() === marcadorBusca.trim().toLowerCase(),
                      ) && (
                        <CommandGroup>
                          <CommandItem
                            value={`__criar_marcador__${marcadorBusca}`}
                            onSelect={() => criarMarcadorInline(marcadorBusca)}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Criar "{marcadorBusca.trim()}"
                          </CommandItem>
                        </CommandGroup>
                      )}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          {isSuper && (
            <div className="space-y-2">
              <Label htmlFor="dev-tenant">Tenant *</Label>
              <Select
                value={tenantSelecionado}
                onValueChange={(v) => setTenantSelecionado(v)}
              >
                <SelectTrigger id="dev-tenant">
                  <SelectValue placeholder="Selecione um tenant" />
                </SelectTrigger>
                <SelectContent>
                  {tenants?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Salvando..." : "Cadastrar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
// Editor da nota. Fica montado uma vez e recebe máquinas diferentes pelo
// `device` — daí o efeito que recarrega o texto: sem ele a caixa abriria com a
// nota da máquina anterior.
function ObservacoesDialog({
  device,
  onClose,
}: {
  device: AddressBookRow | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [texto, setTexto] = useState("");

  useEffect(() => {
    setTexto(device?.observacoes ?? "");
  }, [device]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!device) return;
      const { error } = await supabase
        .from("address_book")
        .update({ observacoes: texto.trim() || null })
        .eq("id", device.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Observações salvas");
      queryClient.invalidateQueries({ queryKey: ["address_book"] });
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  return (
    <Dialog
      open={device !== null}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Observações</DialogTitle>
          <DialogDescription>
            Nota sobre {device?.alias ?? device?.rustdesk_id ?? "esta máquina"}. Quem enxerga a
            máquina na lista enxerga a nota — não guarde senha aqui.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={6}
          placeholder="Ex.: caixa do fundo, do lado do servidor. Só mexer depois das 18h."
        />
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditarDispositivoDialog({
  device,
  onClose,
}: {
  device: AddressBookRow;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [alias, setAlias] = useState(device.alias ?? "");
  const [so, setSo] = useState(device.os ?? "");
  const [clienteId, setClienteId] = useState<string>(device.client_id ?? "");
  const [clienteNome, setClienteNome] = useState<string>(device.device_group ?? "");
  const [clienteOpen, setClienteOpen] = useState(false);
  const [criandoCliente, setCriandoCliente] = useState(false);
  const [novoClienteNome, setNovoClienteNome] = useState("");
  const [novoClienteDoc, setNovoClienteDoc] = useState("");
  const [novoClienteObs, setNovoClienteObs] = useState("");
  const [salvandoCliente, setSalvandoCliente] = useState(false);

  const tenantScope = device.tenant_id;

  // Escolha de cliente: busca no banco enquanto a pessoa digita (useBuscaClientes),
  // e só com a caixa aberta.
  const [buscaCliente, setBuscaCliente] = useState("");
  const buscaClientes = useBuscaClientes({
    empresa: tenantScope,
    termo: buscaCliente,
    habilitado: !!tenantScope && clienteOpen,
  });

  const criarCliente = async () => {
    if (!tenantScope) {
      toast.error("Dispositivo sem tenant — não é possível criar cliente");
      return;
    }
    const nome = novoClienteNome.trim();
    if (!nome) {
      toast.error("Informe o nome do cliente");
      return;
    }
    const digitos = novoClienteDoc.replace(/\D/g, "");
    let document: string | null = null;
    let document_type: "cnpj" | "cpf" | null = null;
    if (digitos.length === 14) {
      document = digitos;
      document_type = "cnpj";
    } else if (digitos.length === 11) {
      document = digitos;
      document_type = "cpf";
    } else if (digitos.length !== 0) {
      toast.error("Informe CNPJ (14) ou CPF (11) dígitos");
      return;
    }
    setSalvandoCliente(true);
    try {
      const { data, error } = await supabase
        .from("clients")
        .insert({
          tenant_id: tenantScope,
          name: nome,
          document,
          document_type,
          observacoes: novoClienteObs.trim() || null,
        })
        .select("id, name, document, document_type")
        .single();
      if (error) {
        if ((error as { code?: string }).code === "23505") {
          const { data: existente, error: eErr } = await supabase
            .from("clients")
            .select("id, name, document, document_type")
            .eq("tenant_id", tenantScope)
            .ilike("name", nome)
            .maybeSingle();
          if (eErr || !existente) throw error;
          await queryClient.invalidateQueries({ queryKey: ["clients_lista", tenantScope] });
          setClienteId(existente.id);
          setClienteNome(existente.name);
          setCriandoCliente(false);
          setNovoClienteNome("");
          setNovoClienteDoc("");
          setNovoClienteObs("");
          setClienteOpen(false);
          toast.success("Cliente já existia — selecionado");
          return;
        }
        throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["clients_lista", tenantScope] });
      setClienteId(data.id);
      setClienteNome(data.name);
      setCriandoCliente(false);
      setNovoClienteNome("");
      setNovoClienteDoc("");
      setNovoClienteObs("");
      setClienteOpen(false);
      toast.success("Cliente criado");
    } catch (err) {
      toast.error((err as Error).message ?? "Falha ao criar cliente");
    } finally {
      setSalvandoCliente(false);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("address_book")
        .update({
          alias: alias.trim() || null,
          client_id: clienteId || null,
          device_group: clienteNome || null,
          os: so.trim() || null,
        })
        .eq("id", device.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dispositivo atualizado");
      queryClient.invalidateQueries({ queryKey: ["address_book"] });
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar dispositivo</DialogTitle>
          <DialogDescription>
            Atualize alias, cliente e sistema operacional. Rustdesk ID e senha não são
            alterados aqui.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-alias">Alias</Label>
            <Input
              id="edit-alias"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Popover open={clienteOpen} onOpenChange={(v) => {
              setClienteOpen(v);
              if (!v) {
                setCriandoCliente(false);
                setBuscaCliente("");
              }
            }}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  disabled={!tenantScope}
                  className="w-full justify-between font-normal"
                >
                  {/* O nome vem do estado (gravado ao escolher ou criar): a busca
                      só traz os 20 primeiros, e o escolhido pode não estar neles. */}
                  <span
                    className={
                      (clienteId && clienteId === device.client_id && device.cliente_nome) || clienteNome
                        ? ""
                        : "text-muted-foreground"
                    }
                  >
                    {clienteId && clienteId === device.client_id && device.cliente_nome
                      ? device.cliente_nome
                      : clienteNome
                        ? clienteNome
                        : tenantScope
                          ? "Sem cliente — selecionar ou criar"
                          : "Dispositivo sem tenant"}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                {criandoCliente ? (
                  <div className="p-3 space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="edit-novo-cliente-nome" className="text-xs">Nome *</Label>
                      <Input
                        id="edit-novo-cliente-nome"
                        value={novoClienteNome}
                        onChange={(e) => setNovoClienteNome(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-novo-cliente-doc" className="text-xs">CNPJ ou CPF</Label>
                      <Input
                        id="edit-novo-cliente-doc"
                        value={novoClienteDoc}
                        onChange={(e) => setNovoClienteDoc(e.target.value)}
                        placeholder="Somente dígitos"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-novo-cliente-obs" className="text-xs">Observações</Label>
                      <Textarea
                        id="edit-novo-cliente-obs"
                        value={novoClienteObs}
                        onChange={(e) => setNovoClienteObs(e.target.value)}
                        rows={2}
                        placeholder="Ex.: falar com a Marta."
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setCriandoCliente(false);
                          setNovoClienteNome("");
                          setNovoClienteDoc("");
                          setNovoClienteObs("");
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={salvandoCliente}
                        onClick={criarCliente}
                      >
                        {salvandoCliente ? "Salvando…" : "Salvar cliente"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Command shouldFilter={false}>
                    {/* shouldFilter={false}: quem filtra é o banco (useBuscaClientes),
                        que ignora acento e pontuação e acha pelo CNPJ/CPF. */}
                    <CommandInput
                      placeholder="Buscar por nome ou CNPJ/CPF…"
                      value={buscaCliente}
                      onValueChange={setBuscaCliente}
                    />
                    <CommandList>
                      <CommandGroup>
                        {!buscaCliente.trim() && (
                          <CommandItem
                            value="__sem_cliente__"
                            onSelect={() => {
                              setClienteId("");
                              setClienteNome("");
                              setClienteOpen(false);
                            }}
                          >
                            <span className="text-muted-foreground">Sem cliente</span>
                            {clienteId === "" && <Check className="ml-auto h-4 w-4" />}
                          </CommandItem>
                        )}
                        {buscaClientes.isLoading && (
                          <div className="px-2 py-3 text-sm text-muted-foreground">Buscando…</div>
                        )}
                        {buscaCliente.trim() !== "" && buscaClientes.data?.clientes.length === 0 && (
                          <div className="px-2 py-3 text-sm text-muted-foreground">
                            Nenhum cliente encontrado.
                          </div>
                        )}
                        {(buscaClientes.data?.clientes ?? []).map((c) => (
                          <CommandItem
                            key={c.id}
                            value={c.id}
                            onSelect={() => {
                              setClienteId(c.id);
                              setClienteNome(c.name);
                              setClienteOpen(false);
                            }}
                          >
                            <span className="truncate">{c.name}</span>
                            {c.document && (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {formatarDocumento(c.document, c.document_type)}
                              </span>
                            )}
                            {c.id === clienteId && <Check className="ml-auto h-4 w-4" />}
                          </CommandItem>
                        ))}
                        {buscaClientes.data &&
                          buscaClientes.data.total > buscaClientes.data.clientes.length && (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground">
                              Mostrando {buscaClientes.data.clientes.length} de{" "}
                              {buscaClientes.data.total}. Digite para achar os outros.
                            </div>
                          )}
                      </CommandGroup>
                      <CommandGroup>
                        <CommandItem
                          value="__criar_cliente__"
                          onSelect={() => setCriandoCliente(true)}
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          Criar cliente
                        </CommandItem>
                      </CommandGroup>
                    </CommandList>
                  </Command>
                )}
              </PopoverContent>
            </Popover>
          </div>
          <MarcadoresField device={device} />
          <div className="space-y-2">
            <Label htmlFor="edit-so">SO</Label>
            <Input id="edit-so" value={so} onChange={(e) => setSo(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MarcadoresField({ device }: { device: AddressBookRow }) {
  const queryClient = useQueryClient();

  const { data: markersList } = useQuery({
    queryKey: ["device_markers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("device_markers")
        .select("id, label, color")
        .order("label");
      if (error) throw error;
      return (data ?? []) as DeviceMarker[];
    },
  });

  const { data: assignedIds } = useQuery({
    queryKey: ["assignments", device.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("device_marker_assignments")
        .select("marker_id")
        .eq("device_id", device.id);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.marker_id as string));
    },
  });

  const removerMutation = useMutation({
    mutationFn: async (markerId: string) => {
      const { error } = await supabase
        .from("device_marker_assignments")
        .delete()
        .eq("device_id", device.id)
        .eq("marker_id", markerId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["device_marker_assignments"] });
      queryClient.invalidateQueries({ queryKey: ["assignments", device.id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const atribuidos = (markersList ?? []).filter((m) => assignedIds?.has(m.id));

  return (
    <div className="space-y-2">
      <Label>Marcadores</Label>
      <SeletorMarcadores
        deviceId={device.id}
        tenantId={device.tenant_id}
        atribuidos={assignedIds ?? new Set()}
        larguraDoGatilho
      >
        <button
          type="button"
          className="flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border border-input bg-transparent px-3 py-1.5 text-left text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {atribuidos.length === 0 ? (
            <span className="text-muted-foreground flex items-center gap-2">
              <Tag className="h-3.5 w-3.5" />
              Adicionar marcadores
            </span>
          ) : (
            atribuidos.map((m) => (
              <Badge
                key={m.id}
                variant="outline"
                className={`gap-1 text-[10px] px-1.5 py-0 ${markerClasses(m.color)}`}
              >
                {m.label}
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    removerMutation.mutate(m.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      removerMutation.mutate(m.id);
                    }
                  }}
                  className="inline-flex cursor-pointer opacity-70 hover:opacity-100"
                  aria-label={`Remover ${m.label}`}
                >
                  <X className="h-3 w-3" />
                </span>
              </Badge>
            ))
          )}
        </button>
      </SeletorMarcadores>
    </div>
  );
}

/**
 * Gerenciador de marcadores: renomear, trocar a cor e excluir.
 *
 * Renomear existe por um motivo prático, não como conveniência: o caso que
 * originou o pedido é erro de digitação. Sem renomear, a única saída seria
 * excluir e reetiquetar as máquinas na mão — exatamente o trabalho que se
 * queria evitar. Excluir fica para o marcador que perdeu o sentido.
 *
 * As vinculações somem junto por conta do `on delete cascade` na FK de
 * device_marker_assignments; não é preciso apagá-las antes.
 */
function GerenciarMarcadoresDialog({
  open,
  onOpenChange,
  marcadores,
  uso,
  onExcluido,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  marcadores: DeviceMarker[];
  uso: Map<string, number>;
  onExcluido: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState("");
  const [cor, setCor] = useState<string>(MARKER_COLOR_TOKENS[0]);
  const [excluindo, setExcluindo] = useState<DeviceMarker | null>(null);

  useEffect(() => {
    if (!open) {
      setEditando(null);
      setExcluindo(null);
    }
  }, [open]);

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["device_markers"] });
    queryClient.invalidateQueries({ queryKey: ["device_marker_assignments"] });
  };

  const renomear = useMutation({
    mutationFn: async (vars: { id: string; label: string; color: string }) => {
      const { error } = await supabase
        .from("device_markers")
        .update({ label: vars.label, color: vars.color })
        .eq("id", vars.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Marcador atualizado");
      invalidar();
      setEditando(null);
    },
    onError: (err: { code?: string; message: string }) => {
      // Índice único case-insensitive por tenant: renomear para um nome que já
      // existe cai aqui. A mensagem crua do Postgres não ajudaria ninguém.
      if (err.code === "23505") {
        toast.error("Já existe um marcador com esse nome.");
        return;
      }
      toast.error(err.message);
    },
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("device_markers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, id) => {
      toast.success("Marcador excluído");
      onExcluido(id);
      invalidar();
      setExcluindo(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const abrirEdicao = (m: DeviceMarker) => {
    setEditando(m.id);
    setRascunho(m.label);
    setCor(m.color ?? MARKER_COLOR_TOKENS[0]);
  };

  const salvar = () => {
    const label = rascunho.trim();
    if (!editando || !label) return;
    renomear.mutate({ id: editando, label, color: cor });
  };

  const pedirExclusao = (m: DeviceMarker) => {
    // Marcador sem uso não tem o que perder: some direto, sem confirmação.
    if ((uso.get(m.id) ?? 0) === 0) {
      excluir.mutate(m.id);
      return;
    }
    setExcluindo(m);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Gerenciar marcadores</DialogTitle>
            <DialogDescription>
              Renomeie para corrigir um erro de digitação sem desvincular as máquinas. Exclua
              quando o marcador não fizer mais sentido.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
            {marcadores.length === 0 && (
              <p className="rounded-md border border-border/60 bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
                Nenhum marcador cadastrado ainda.
              </p>
            )}
            {marcadores.map((m) => {
              const emUso = uso.get(m.id) ?? 0;
              const emEdicao = editando === m.id;
              return (
                <div key={m.id} className="rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
                  {emEdicao ? (
                    <div className="space-y-2.5">
                      <Input
                        autoFocus
                        value={rascunho}
                        maxLength={40}
                        disabled={renomear.isPending}
                        aria-label={`Novo nome para ${m.label}`}
                        onChange={(e) => setRascunho(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") salvar();
                          if (e.key === "Escape") setEditando(null);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {MARKER_COLOR_TOKENS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setCor(c)}
                            aria-label={`Cor ${c}`}
                            aria-pressed={cor === c}
                            className={`grid h-7 w-7 place-items-center rounded-md border transition-colors ${
                              cor === c ? "border-primary bg-primary/10" : "border-border/60"
                            }`}
                          >
                            <span className={`h-2.5 w-2.5 rounded-full ${markerDotClass(c)}`} />
                          </button>
                        ))}
                        <div className="ml-auto flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditando(null)}
                            disabled={renomear.isPending}
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            onClick={salvar}
                            disabled={!rascunho.trim() || renomear.isPending}
                          >
                            Salvar
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${markerDotClass(m.color)}`}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm">{m.label}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {emUso === 0 ? "sem uso" : `${emUso} máquina${emUso === 1 ? "" : "s"}`}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => abrirEdicao(m)}
                        aria-label={`Renomear ${m.label}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => pedirExclusao(m)}
                        disabled={excluir.isPending}
                        aria-label={`Excluir ${m.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={excluindo !== null} onOpenChange={(v) => !v && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{excluindo?.label}»?</AlertDialogTitle>
            <AlertDialogDescription>
              O marcador será removido de {uso.get(excluindo?.id ?? "") ?? 0} dispositivo(s). As
              máquinas continuam cadastradas — só perdem esta etiqueta. Não há como desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => excluindo && excluir.mutate(excluindo.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir marcador
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
