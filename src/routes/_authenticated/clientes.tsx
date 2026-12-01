import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buscarTodas } from "@/lib/buscar-todas";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { OttoVazio } from "@/components/otto/otto";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Store,
  Pencil,
  Plus,
  Upload,
  AlertTriangle,
  Search,
  ChevronRight,
  MonitorSmartphone,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ImportarClientesDialog } from "@/components/importar-clientes-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  NotaObservacao,
  SwitchObservacaoHover,
  useObservacaoHover,
} from "@/components/nota-observacao";
import {
  formatarDocumento,
  formatarTelefone,
  normalizarDocumento,
  normalizarTelefone,
  normalizarTexto,
} from "@/lib/clientes";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [{ title: "Clientes — Acessofast" }, { name: "robots", content: "noindex" }],
  }),
  component: ClientesPage,
});

type ClientRow = {
  id: string;
  name: string;
  document: string | null;
  document_type: string | null;
  phone: string | null;
  is_active: boolean;
  // Nota livre sobre QUEM se atende ("falar com a Marta", "não atende
  // sábado") — a nota da máquina é outra, e mora no address_book.
  observacoes: string | null;
};

/**
 * Linha de cliente + detalhe com as máquinas dele.
 *
 * A tela listava nome, documento e uma contagem — dava para saber que o cliente
 * tem 4 máquinas, não QUAIS. Abrir a linha responde isso sem sair da tela.
 *
 * Não há botão Conectar aqui de propósito: conectar passa por elegibilidade,
 * escolha entre grátis e crédito e cinco estados de bloqueio, tudo já resolvido
 * em Dispositivos. Duplicar esse fluxo criaria uma segunda implementação da
 * regra de cobrança — o link leva para lá, onde ela mora.
 */
function LinhaCliente({
  cliente,
  tenantId,
  totalDispositivos,
  temTelefone,
  totalColunas,
  aberta,
  obsHover,
  onToggle,
  onEditar,
}: {
  cliente: ClientRow;
  tenantId: string;
  totalDispositivos: number;
  temTelefone: boolean;
  totalColunas: number;
  aberta: boolean;
  obsHover: boolean;
  onToggle: () => void;
  onEditar: () => void;
}) {
  // Só busca quando a linha abre: uma consulta por cliente carregada de antemão
  // seria dezenas de idas ao banco que ninguém pediu.
  const { data: maquinas, isLoading } = useQuery({
    queryKey: ["cliente-dispositivos", cliente.id],
    enabled: aberta,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_dispositivo_status")
        .select("id, alias, rustdesk_id, os, last_online, is_active, status_presenca")
        .eq("tenant_id", tenantId)
        .eq("client_id", cliente.id)
        .order("alias");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Contado pelo status do banco, não por uma janela repetida aqui. Esta tela
  // tinha a terceira cópia da regra — e era a que ninguém lembrava de atualizar.
  const online = (maquinas ?? []).filter((m) => m.status_presenca === "online").length;

  return (
    <>
      <TableRow className={aberta ? "bg-muted/40" : undefined}>
        <TableCell className="pr-0">
          {totalDispositivos > 0 && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={onToggle}
              aria-expanded={aberta}
              aria-label={
                aberta ? `Recolher ${cliente.name}` : `Ver máquinas de ${cliente.name}`
              }
            >
              <ChevronRight
                className={`h-4 w-4 transition-transform ${aberta ? "rotate-90" : ""}`}
              />
            </Button>
          )}
        </TableCell>
        <TableCell className="font-medium">
          <span className="flex items-center gap-1.5">
            {cliente.name}
            <NotaObservacao
              texto={cliente.observacoes}
              hover={obsHover}
              onAbrir={onEditar}
              rotulo="Observações do cliente"
            />
          </span>
        </TableCell>
        <TableCell className="text-sm text-muted-foreground">
          {formatarDocumento(cliente.document, cliente.document_type) ?? "—"}
        </TableCell>
        {temTelefone && (
          <TableCell className="text-sm text-muted-foreground">
            {formatarTelefone(cliente.phone) ?? "—"}
          </TableCell>
        )}
        <TableCell>
          <span className="flex items-center gap-2">
            {totalDispositivos}
            {aberta && online > 0 && (
              <Badge variant="outline" className="text-emerald-500">
                {online} online
              </Badge>
            )}
          </span>
        </TableCell>
        <TableCell>
          <Button size="sm" variant="outline" onClick={onEditar}>
            <Pencil className="h-3.5 w-3.5 mr-1" />
            Editar
          </Button>
        </TableCell>
      </TableRow>

      {aberta && (
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableCell colSpan={totalColunas} className="p-0">
            <div className="px-4 py-3">
              {isLoading && <Skeleton className="h-16 w-full" />}
              {!isLoading && (maquinas?.length ?? 0) === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Nenhuma máquina vinculada a {cliente.name}. O vínculo é feito em Dispositivos,
                  ao editar a máquina.
                </p>
              )}
              {!isLoading && (maquinas?.length ?? 0) > 0 && (
                <div className="rounded-md border border-border/60 bg-background overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Máquina</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead>Sistema</TableHead>
                        <TableHead className="text-right">Último acesso</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {maquinas?.map((m) => {
                        const ativa = m.status_presenca === "online";
                        return (
                          <TableRow key={m.id}>
                            <TableCell>
                              <span className="flex items-center gap-2">
                                <MonitorSmartphone className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <span className="min-w-0">
                                  <span className="block text-sm">
                                    {m.alias?.trim() || (
                                      <span className="text-muted-foreground">sem apelido</span>
                                    )}
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {m.rustdesk_id}
                                  </span>
                                </span>
                              </span>
                            </TableCell>
                            <TableCell>
                              {!m.is_active ? (
                                <Badge variant="secondary">inativa</Badge>
                              ) : ativa ? (
                                <Badge variant="default">online</Badge>
                              ) : (
                                <Badge variant="outline">offline</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {m.os ?? "—"}
                            </TableCell>
                            <TableCell className="text-right text-xs text-muted-foreground">
                              {m.last_online
                                ? new Date(m.last_online).toLocaleString("pt-BR")
                                : "nunca"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <div className="border-t border-border/60 px-3 py-2">
                    <Link
                      to="/dispositivos"
                      className="text-xs text-primary underline-offset-4 hover:underline"
                    >
                      Abrir em Dispositivos para conectar
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function ClientesPage() {
  const queryClient = useQueryClient();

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
  const [tenantSelecionado, setTenantSelecionado] = useState<string>("");
  const effectiveTenant = isSuper ? tenantSelecionado : (me?.tenant_id ?? "");

  const { data: tenants } = useQuery({
    queryKey: ["tenants-clientes-select"],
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

  const { data: consulta, isLoading } = useQuery({
    queryKey: ["clientes-lista", effectiveTenant],
    enabled: !!effectiveTenant,
    queryFn: async () => {
      // Em páginas (ver buscarTodas): a API corta em 1000 linhas, e a Delvale
      // tem mais que isso — os clientes de "S" a "Z" sumiam desta tela.
      const colunas = "id, name, document, document_type, is_active, observacoes";
      const buscar = (selecao: string) =>
        buscarTodas((de, ate) =>
          supabase
            .from("clients")
            .select(selecao)
            .eq("tenant_id", effectiveTenant)
            .order("name")
            .order("id")
            .range(de, ate),
        );
      try {
        const rows = await buscar(`${colunas}, phone`);
        return { rows: rows as unknown as ClientRow[], temTelefone: true };
      } catch (e) {
        // 42703 = coluna inexistente. A migração 20260729120000 (clients.phone)
        // ainda não foi aplicada neste banco: a tela segue listando os clientes
        // normalmente, só sem o campo telefone, em vez de ficar vazia.
        if ((e as { code?: string } | null)?.code !== "42703") throw e;
      }
      const rows = (await buscar(colunas)) as unknown as Omit<ClientRow, "phone">[];
      return {
        rows: rows.map((c) => ({ ...c, phone: null })) as ClientRow[],
        temTelefone: false,
      };
    },
  });

  const clientes = consulta?.rows;
  const temTelefone = consulta?.temTelefone ?? true;
  // +1 da coluna do chevron que abre a linha.
  const totalColunas = (temTelefone ? 5 : 4) + 1;

  const [clienteAberto, setClienteAberto] = useState<string | null>(null);
  const [obsHover, setObsHover] = useObservacaoHover();

  const [busca, setBusca] = useState("");

  const visiveis = useMemo(() => {
    const lista = clientes ?? [];
    const termo = busca.trim();
    if (!termo) return lista;
    const texto = normalizarTexto(termo);
    const digitos = termo.replace(/\D/g, "");
    return lista.filter((c) => {
      if (texto && normalizarTexto(c.name).includes(texto)) return true;
      // Documento e telefone comparam só dígito contra dígito: assim "47 99682"
      // acha o mesmo que "4799682" e a máscara exibida na tela não atrapalha.
      if (!digitos) return false;
      return (
        (c.document ?? "").replace(/\D/g, "").includes(digitos) ||
        (c.phone ?? "").replace(/\D/g, "").includes(digitos)
      );
    });
  }, [clientes, busca]);

  const { data: deviceCounts } = useQuery({
    queryKey: ["clientes-device-counts", effectiveTenant],
    enabled: !!effectiveTenant,
    queryFn: async () => {
      const data = await buscarTodas((de, ate) =>
        supabase
          .from("address_book")
          .select("client_id")
          .eq("tenant_id", effectiveTenant)
          .order("id")
          .range(de, ate),
      );
      const map: Record<string, number> = {};
      for (const row of data) {
        const cid = (row as { client_id: string | null }).client_id;
        if (!cid) continue;
        map[cid] = (map[cid] ?? 0) + 1;
      }
      return map;
    },
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ClientRow | null>(null);

  const invalidarListas = () => {
    queryClient.invalidateQueries({ queryKey: ["clientes-lista", effectiveTenant] });
    queryClient.invalidateQueries({ queryKey: ["clientes-device-counts", effectiveTenant] });
    queryClient.invalidateQueries({ queryKey: ["clients_lista"] });
    queryClient.invalidateQueries({ queryKey: ["address_book"] });
  };

  const abrirCriar = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const abrirEditar = (c: ClientRow) => {
    setEditing(c);
    setDialogOpen(true);
  };

  if (me && !isSuper && !me.tenant_id) {
    return (
      <div className="p-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Clientes</CardTitle>
            <CardDescription>Nenhuma empresa vinculada ao seu perfil.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="text-sm text-muted-foreground">
            Clientes cadastrados na empresa e vínculo com dispositivos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isSuper && (
            <Select value={tenantSelecionado} onValueChange={setTenantSelecionado}>
              <SelectTrigger className="w-[260px]">
                <SelectValue placeholder="Selecione uma empresa" />
              </SelectTrigger>
              <SelectContent>
                {tenants?.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setImportOpen(true)}
            disabled={!effectiveTenant}
          >
            <Upload className="h-4 w-4 mr-1" />
            Importar planilha
          </Button>
          <Button size="sm" onClick={abrirCriar} disabled={!effectiveTenant}>
            <Plus className="h-4 w-4 mr-1" />
            Novo cliente
          </Button>
        </div>
      </div>

      {effectiveTenant && !isLoading && !temTelefone && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Campo de telefone indisponível</AlertTitle>
          <AlertDescription className="text-sm text-muted-foreground">
            A coluna <code>phone</code> ainda não existe no banco, então telefone não é exibido
            nem gravado — inclusive na importação de planilha. Aplique a migração
            <code className="mx-1">supabase/migrations/20260729120000_clients_phone.sql</code>
            e importe a planilha de novo escolhendo “Atualizar cadastro” para preencher os
            telefones dos clientes já cadastrados.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Store className="h-4 w-4 text-primary" />
                Clientes cadastrados
              </CardTitle>
              <CardDescription>
                {!effectiveTenant
                  ? "Selecione uma empresa"
                  : !clientes
                  ? "Carregando…"
                  : busca.trim()
                  ? `${visiveis.length} de ${clientes.length} cliente(s)`
                  : `${clientes.length} cliente(s)`}
              </CardDescription>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <SwitchObservacaoHover hover={obsHover} onChange={setObsHover} />
              <div className="relative w-full sm:w-[288px]">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Buscar por nome, CNPJ/CPF ou telefone…"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  disabled={!effectiveTenant}
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-9" />
                  <TableHead>Cliente</TableHead>
                  <TableHead>CNPJ / CPF</TableHead>
                  {temTelefone && <TableHead>Telefone</TableHead>}
                  <TableHead>Dispositivos</TableHead>
                  <TableHead className="w-24">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!effectiveTenant && (
                  <TableRow>
                    <TableCell
                      colSpan={totalColunas}
                      className="text-center text-muted-foreground py-10"
                    >
                      Selecione uma empresa para listar os clientes.
                    </TableCell>
                  </TableRow>
                )}
                {effectiveTenant && isLoading &&
                  Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: totalColunas }).map((_, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-4 w-24" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                {effectiveTenant && !isLoading && visiveis.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={totalColunas}>
                      {busca.trim() ? (
                        <OttoVazio
                          estado="aguardando"
                          titulo={`Nenhum cliente encontrado para “${busca.trim()}”.`}
                        />
                      ) : (
                        <OttoVazio estado="ola" titulo="Nenhum cliente cadastrado ainda." />
                      )}
                    </TableCell>
                  </TableRow>
                )}
                {effectiveTenant &&
                  !isLoading &&
                  visiveis.map((c) => (
                    <LinhaCliente
                      key={c.id}
                      cliente={c}
                      tenantId={effectiveTenant}
                      totalDispositivos={deviceCounts?.[c.id] ?? 0}
                      temTelefone={temTelefone}
                      totalColunas={totalColunas}
                      aberta={clienteAberto === c.id}
                      obsHover={obsHover}
                      onToggle={() =>
                        setClienteAberto((a) => (a === c.id ? null : c.id))
                      }
                      onEditar={() => abrirEditar(c)}
                    />
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ClienteDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={effectiveTenant}
        editing={editing}
        temTelefone={temTelefone}
        onSaved={invalidarListas}
      />

      <ImportarClientesDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        tenantId={effectiveTenant}
        existentes={clientes ?? []}
        temTelefone={temTelefone}
        onImportado={invalidarListas}
      />
    </div>
  );
}

function ClienteDialog({
  open,
  onOpenChange,
  tenantId,
  editing,
  temTelefone,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tenantId: string;
  editing: ClientRow | null;
  temTelefone: boolean;
  onSaved: () => void;
}) {
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [telefone, setTelefone] = useState("");
  const [observacoes, setObservacoes] = useState("");

  useMemo(() => {
    if (open) {
      setNome(editing?.name ?? "");
      setDocumento(editing?.document?.replace(/\D/g, "") ?? "");
      setTelefone(formatarTelefone(editing?.phone ?? null) ?? "");
      setObservacoes(editing?.observacoes ?? "");
    }
  }, [open, editing]);

  const mutation = useMutation({
    mutationFn: async () => {
      const nomeTrim = nome.trim();
      if (!nomeTrim) throw new Error("Informe o nome do cliente");
      const doc = normalizarDocumento(documento);
      if (doc.erro) throw new Error(doc.erro);
      const tel = normalizarTelefone(telefone);
      if (tel.erro) throw new Error(tel.erro);
      // Sem a coluna phone no banco, mandar o campo derrubaria o salvamento
      // inteiro; o resto do cadastro continua funcionando.
      const campos = {
        name: nomeTrim,
        document: doc.document,
        document_type: doc.document_type,
        observacoes: observacoes.trim() || null,
        ...(temTelefone ? { phone: tel.phone } : {}),
      };

      if (editing) {
        const { error } = await supabase.from("clients").update(campos).eq("id", editing.id);
        if (error) throw error;
      } else {
        if (!tenantId) throw new Error("Empresa não selecionada");
        const { error } = await supabase
          .from("clients")
          .insert({ tenant_id: tenantId, ...campos });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Cliente atualizado" : "Cliente criado");
      onOpenChange(false);
      onSaved();
    },
    onError: (err: { code?: string; message?: string }) => {
      if (err?.code === "23505") {
        toast.error("Já existe um cliente com esse nome ou documento nesta empresa");
        return;
      }
      toast.error(err?.message ?? "Erro ao salvar cliente");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Atualize os dados do cliente."
              : "Cadastre um novo cliente na empresa selecionada."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="cliente-nome">Nome *</Label>
            <Input
              id="cliente-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cliente-doc">CNPJ ou CPF</Label>
            <Input
              id="cliente-doc"
              value={documento}
              onChange={(e) => setDocumento(e.target.value)}
              placeholder="Somente dígitos (14 = CNPJ, 11 = CPF)"
            />
          </div>
          {temTelefone && (
            <div className="space-y-2">
              <Label htmlFor="cliente-tel">Telefone</Label>
              <Input
                id="cliente-tel"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(47) 99999-9999"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="cliente-obs">Observações</Label>
            <Textarea
              id="cliente-obs"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={4}
              placeholder="Ex.: falar com a Marta. Não atende sábado."
            />
            <p className="text-xs text-muted-foreground">
              Aparece na lista como uma nota ao lado do nome. Quem enxerga o cliente
              enxerga a nota — não guarde senha aqui.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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