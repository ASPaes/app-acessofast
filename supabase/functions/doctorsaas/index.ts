// supabase/functions/doctorsaas/index.ts
// AcessoFast — a API que o DoctorSaaS chama. Primeira superficie de ENTRADA do
// painel: todas as outras functions exigem sessao de usuario, esta se autentica
// por chave.
//
// AUTENTICACAO
// Header `X-AcessoFast-Key`. A chave nao esta em lugar nenhum do nosso banco —
// guardamos o SHA-256 dela (integration_keys.key_hash), entao o lookup e pelo
// hash do que chegou. Isso tambem responde "de quem e esta chamada": a chave e
// emitida POR tenant, e o tenant dela e o unico que a chamada alcanca. Nao ha
// parametro de empresa em lugar nenhum deste arquivo, de proposito — se
// houvesse, seria uma forma de um assinante escrever no cadastro de outro.
//
// verify_jwt PRECISA estar desligado no deploy. Nao e afrouxamento: e que a
// autenticacao daqui e a chave, e o JWT do Supabase exigiria uma sessao que o
// DoctorSaaS nao tem nem deve ter.
//
// QUATRO ACOES
//   vincular_conversa     de quem e esta conversa. Casa o CNPJ, cria o cliente
//                         se faltar, grava o vinculo. E o que faz a tela de
//                         escolher cliente sumir. Com "criar": false vira
//                         consulta: responde se existe sem escrever cadastro.
//   sincronizar_clientes  a carteira em lote. Cria o que falta E CORRIGE o nome
//                         do que ja existe: o DoctorSaaS e a fonte da verdade do
//                         nome, decisao de 21/08/2026. Casamento so por CNPJ
//                         exato — nome nunca casa nada, so e escrito.
//                         Cliente desativado depende de configuracao da empresa
//                         (integration_settings.reactivate_on_sync).
//   metricas              os numeros de Operacao do painel (resumo, por dia,
//                         por tecnico, por computador), das MESMAS funcoes
//                         ops_* que o painel chama. Mesmo numero nos dois lados.
//   atendimentos          a lista crua, paginada por cursor, para o parceiro
//                         guardar e recortar do jeito dele.
//                         As duas de leitura so respondem com a empresa tendo
//                         ligado em Integracoes (integration_settings.share_metrics).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-acessofast-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Teto por chamada. Carteira maior que isso vem paginada — evita uma requisicao
// de 20 MB derrubar a function e o cadastro entrar pela metade sem ninguem ver.
const MAX_CLIENTES = 500;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function soDigitos(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "");
}

// Mesma normalizacao do indice clients_tenant_name_uk — lower(btrim(name)).
// Comparar assim evita gravar de novo o que so difere em espaco ou caixa.
function chaveNome(v: string): string {
  return v.trim().toLowerCase();
}

// 23505 e violacao de indice unico, e aqui isso quase sempre quer dizer que o
// nome ja pertence a outro cliente ativo. Vale reportar com esse nome: quem le
// a resposta precisa saber que foi grafia, nao pane.
function motivoDoErro(e: { code?: string; message?: string }): string {
  return e?.code === "23505" ? "nome_em_uso" : `falha:${e?.code ?? "?"}`;
}

type EmpresaEntrada = { nome?: string; cnpj?: string; telefone?: string };

// --- leitura de metricas ----------------------------------------------------

// Mesmo teto de periodo da retencao padrao de connection_logs (180 dias): pedir
// mais que isso devolveria zeros que parecem dado.
const MAX_DIAS = 180;
const MAX_LIMITE_ATENDIMENTOS = 500;
const PARTES_METRICAS = ["resumo", "por_dia", "por_tecnico", "por_dispositivo"] as const;
type ParteMetrica = (typeof PARTES_METRICAS)[number];

function inteiroEntre(v: unknown, min: number, max: number, padrao: number): number {
  const n = Math.trunc(Number(v));
  if (v === undefined || v === null || v === "" || !Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}

// undefined = nao veio; null = veio e nao e data. A diferenca vira 400 em vez
// de cair calada no padrao — periodo errado lido como "ultimos 30 dias" e o
// tipo de engano que so aparece no relatorio de alguem.
function lerData(v: unknown): Date | null | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cursor opaco para o parceiro: e so (inicio, id) do ultimo atendimento da
// pagina. Opaco para ninguem montar um na mao e depender do formato.
function codificarCursor(inicio: string, id: string): string {
  return btoa(JSON.stringify([inicio, id]))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodificarCursor(v: string): { inicio: string; id: string } | null {
  try {
    const b64 = v.replace(/-/g, "+").replace(/_/g, "/");
    const [inicio, id] = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
    if (typeof inicio !== "string" || Number.isNaN(new Date(inicio).getTime())) return null;
    if (typeof id !== "string" || !UUID_RE.test(id)) return null;
    return { inicio, id };
  } catch {
    return null;
  }
}

type LinhaAtendimento = {
  id: string;
  inicio: string;
  fim: string | null;
  duracao_s: number | null;
  status: string;
  ultimo_sinal: string | null;
  origem: string;
  fora_horario_comercial: boolean;
  barrado_horario_acesso: boolean;
  tecnico_id: string | null;
  tecnico_nome: string | null;
  tecnico_email: string | null;
  dispositivo_id: string | null;
  rustdesk_id: string;
  dispositivo_apelido: string | null;
  cliente_id: string | null;
  cliente_nome: string | null;
  cliente_documento: string | null;
};

function formatarAtendimento(l: LinhaAtendimento) {
  return {
    id: l.id,
    inicio: l.inicio,
    fim: l.fim,
    duracao_s: l.duracao_s,
    status: l.status,
    ultimo_sinal: l.ultimo_sinal,
    origem: l.origem,
    fora_horario_comercial: l.fora_horario_comercial,
    barrado_horario_acesso: l.barrado_horario_acesso,
    // Sem tecnico = acesso aberto direto pelo executavel, fora do painel.
    tecnico:
      l.tecnico_id || l.tecnico_email
        ? { id: l.tecnico_id, nome: l.tecnico_nome, email: l.tecnico_email }
        : null,
    dispositivo: { id: l.dispositivo_id, rustdesk_id: l.rustdesk_id, apelido: l.dispositivo_apelido },
    cliente: l.cliente_id
      ? { id: l.cliente_id, nome: l.cliente_nome, documento: l.cliente_documento }
      : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const chave = req.headers.get("x-acessofast-key") ?? "";
    if (!chave) return json({ error: "chave_ausente" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    // A busca e pelo hash: chave errada nao encontra linha, e nunca chegamos a
    // comparar texto com texto.
    const { data: registro } = await admin
      .from("integration_keys")
      .select("id, tenant_id, revoked_at")
      .eq("key_hash", await sha256Hex(chave))
      .maybeSingle();

    if (!registro || registro.revoked_at) return json({ error: "chave_invalida" }, 401);
    const tenantId = registro.tenant_id as string;

    const body = await req.json().catch(() => ({}));
    const acao = String(body?.acao ?? "");

    // "Essa integracao esta viva?" sem precisar abrir log. Falhar aqui nao pode
    // derrubar a chamada — e telemetria, nao regra.
    void admin
      .from("integration_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", registro.id)
      .then(() => {});

    // ------------------------------------------------------------------
    if (acao === "vincular_conversa") {
      const conv = String(body?.conv ?? "").trim();
      if (!conv || conv.length > 200) return json({ error: "conv_invalido" }, 400);

      const entrada = (body?.empresa ?? {}) as EmpresaEntrada;
      const cnpj = soDigitos(entrada.cnpj);
      const nome = String(entrada.nome ?? "").trim();
      if (cnpj.length !== 14) return json({ error: "cnpj_invalido" }, 400);

      // Consultar sem criar. Pedido do DoctorSaaS quando o cadastro em massa
      // saiu de cena: o cadastro passa a ser acao explicita do tecnico, na
      // janelinha, e a API so responde se a empresa existe. Ausente = true,
      // para nao quebrar quem ja chama.
      //
      // "criar": false suprime a CRIACAO, nao toda escrita. Cliente que ja
      // existe continua sendo renomeado quando a grafia difere (o DoctorSaaS
      // manda no nome) e a conversa continua sendo vinculada — sem o vinculo a
      // consulta nao serviria para nada, a janelinha voltaria a perguntar.
      const podeCriar = body?.criar !== false;

      const { data: exatos } = await admin
        .from("clients")
        .select("id, name, document")
        .eq("tenant_id", tenantId)
        .eq("is_active", true)
        .eq("document", cnpj);

      let cliente = (exatos ?? [])[0] ?? null;
      let criado = false;

      // CNPJ exato e nome diferente: o DoctorSaaS manda no nome, entao corrige
      // na hora, sem esperar a proxima importacao em lote. Nao vale para o
      // casamento por raiz mais abaixo — la o CNPJ e de OUTRA unidade, e o nome
      // que veio e da unidade errada.
      //
      // Falhar aqui nao derruba o vinculo. O nome colide com o de outro cliente
      // ativo (clients_tenant_name_uk) uma vez ou outra, e ficar sem vincular a
      // conversa por causa de grafia seria trocar um problema pequeno por um
      // grande — o tecnico voltaria a escolher cliente na mao.
      if (cliente && nome && chaveNome(cliente.name) !== chaveNome(nome)) {
        const { error: rErr } = await admin
          .from("clients")
          .update({ name: nome })
          .eq("id", cliente.id);
        if (rErr) console.warn("doctorsaas_rename_ignorado", cliente.id, rErr.code);
        else cliente = { ...cliente, name: nome };
      }

      if (!cliente) {
        // Sem o CNPJ exato, tenta a raiz: matriz e filial quase nunca batem
        // entre dois cadastros diferentes.
        const { data: raiz } = await admin
          .from("clients")
          .select("id, name, document")
          .eq("tenant_id", tenantId)
          .eq("is_active", true)
          .eq("document_type", "cnpj")
          .like("document", `${cnpj.slice(0, 8)}%`);

        const irmaos = raiz ?? [];
        if (irmaos.length === 1) {
          cliente = irmaos[0];
        } else if (irmaos.length > 1) {
          // Varias unidades do grupo e nenhuma com este CNPJ. Escolher uma seria
          // chute, e chute errado manda o tecnico para as maquinas da filial
          // errada. Melhor deixar a janelinha perguntar.
          return json({
            ok: true,
            vinculado: false,
            motivo: "varias_unidades",
            detalhe: "O grupo tem mais de uma unidade e nenhuma com este CNPJ exato.",
          });
        }
      }

      if (!cliente && !podeCriar) {
        // Nada foi escrito: nem cliente, nem vinculo. Vincular a coisa nenhuma
        // seria pior que nao vincular — a janelinha abriria em um cliente que o
        // tecnico nunca escolheu.
        return json({
          ok: true,
          vinculado: false,
          motivo: "nao_encontrado",
          detalhe: "Nenhum cliente com este CNPJ, e criar nao foi autorizado nesta chamada.",
        });
      }

      if (!cliente) {
        if (!nome) return json({ error: "nome_obrigatorio_para_criar" }, 400);
        const { data: novo, error: cErr } = await admin
          .from("clients")
          .insert({
            tenant_id: tenantId,
            name: nome,
            document: cnpj,
            document_type: "cnpj",
            phone: soDigitos(entrada.telefone) || null,
          })
          .select("id, name, document")
          .single();
        if (cErr) return json({ error: "falha_ao_criar_cliente", detalhe: cErr.message }, 500);
        cliente = novo;
        criado = true;
      }

      const { error: vErr } = await admin
        .from("doctorsaas_conversation_links")
        .upsert(
          { tenant_id: tenantId, conversation_id: conv, client_id: cliente!.id },
          { onConflict: "tenant_id,conversation_id" },
        );
      if (vErr) return json({ error: "falha_ao_vincular", detalhe: vErr.message }, 500);

      return json({
        ok: true,
        vinculado: true,
        cliente_criado: criado,
        cliente: { id: cliente!.id, nome: cliente!.name },
      });
    }

    // ------------------------------------------------------------------
    if (acao === "sincronizar_clientes") {
      const lista = Array.isArray(body?.clientes) ? (body.clientes as EmpresaEntrada[]) : null;
      if (!lista) return json({ error: "clientes_ausente" }, 400);
      if (lista.length > MAX_CLIENTES) {
        return json({ error: "lote_grande_demais", maximo: MAX_CLIENTES }, 400);
      }

      const validos: { cnpj: string; nome: string; telefone: string | null }[] = [];
      const recusados: { cnpj: string; motivo: string }[] = [];
      for (const item of lista) {
        const cnpj = soDigitos(item?.cnpj);
        const nome = String(item?.nome ?? "").trim();
        if (cnpj.length !== 14) recusados.push({ cnpj, motivo: "cnpj_invalido" });
        else if (!nome) recusados.push({ cnpj, motivo: "nome_vazio" });
        else validos.push({ cnpj, nome, telefone: soDigitos(item?.telefone) || null });
      }

      // Quem manda em cliente desativado e escolha da empresa. Linha ausente vale
      // o padrao conservador: nao reativa, porque desativar aqui foi decisao de
      // quem opera o painel e uma sincronizacao nao deve desfazer sozinha.
      const { data: config } = await admin
        .from("integration_settings")
        .select("reactivate_on_sync")
        .eq("tenant_id", tenantId)
        .eq("provider", "doctorsaas")
        .maybeSingle();
      const reativar = config?.reactivate_on_sync === true;

      // Uma consulta so para saber o que ja existe, em vez de uma por cliente.
      // is_active vem junto por causa da configuracao acima.
      const { data: existentes } = await admin
        .from("clients")
        .select("id, name, phone, document, is_active")
        .eq("tenant_id", tenantId)
        .in(
          "document",
          validos.map((v) => v.cnpj),
        );
      const porDoc = new Map((existentes ?? []).map((c) => [c.document as string, c]));

      const novos: typeof validos = [];
      const paraCorrigir: {
        id: string;
        cnpj: string;
        patch: Record<string, string | boolean>;
        reativa: boolean;
      }[] = [];
      let inalterados = 0;

      for (const v of validos) {
        const atual = porDoc.get(v.cnpj);
        if (!atual) {
          novos.push(v);
          continue;
        }
        const inativo = !atual.is_active;
        if (inativo && !reativar) {
          recusados.push({ cnpj: v.cnpj, motivo: "cliente_inativo" });
          continue;
        }
        // O DoctorSaaS manda no nome: se difere, o nosso e que esta velho.
        // O telefone nao segue a mesma regra — so preenchemos o que esta vazio.
        // Na pratica o DoctorSaaS tem varios contatos por CNPJ, entao o numero
        // que chega e um deles, nao "o" telefone da empresa.
        const patch: Record<string, string | boolean> = {};
        if (inativo) patch.is_active = true;
        if (chaveNome(String(atual.name)) !== chaveNome(v.nome)) patch.name = v.nome;
        if (!atual.phone && v.telefone) patch.phone = v.telefone;
        if (Object.keys(patch).length > 0) {
          paraCorrigir.push({
            id: atual.id as string,
            cnpj: v.cnpj,
            patch,
            reativa: inativo,
          });
        } else {
          inalterados++;
        }
      }

      // Insercao em bloco, que e o caminho normal. Se UMA linha colidir de nome
      // com cliente ativo (clients_tenant_name_uk), o INSERT inteiro morre — e
      // dai a segunda tentativa, uma a uma, para o lote entrar todo menos as
      // colisoes de verdade. Custa caro so quando ja deu errado.
      let criados = 0;
      const paraInserir = novos.map((v) => ({
        tenant_id: tenantId,
        name: v.nome,
        document: v.cnpj,
        document_type: "cnpj",
        phone: v.telefone,
      }));

      if (paraInserir.length > 0) {
        const { data: inseridos, error: iErr } = await admin
          .from("clients")
          .insert(paraInserir)
          .select("id");
        if (!iErr) {
          criados = (inseridos ?? []).length;
        } else {
          for (const linha of paraInserir) {
            const { error: uErr } = await admin.from("clients").insert(linha);
            if (!uErr) criados++;
            else recusados.push({ cnpj: linha.document, motivo: motivoDoErro(uErr) });
          }
        }
      }

      // Correcoes uma a uma de proposito: UPDATE nao tem ON CONFLICT, entao em
      // bloco uma colisao de nome levaria as outras junto. Sao poucas depois da
      // primeira carga — o normal e esta lista vir vazia.
      let atualizados = 0;
      let reativados = 0;
      for (const c of paraCorrigir) {
        const { error: aErr } = await admin.from("clients").update(c.patch).eq("id", c.id);
        if (aErr) {
          recusados.push({ cnpj: c.cnpj, motivo: motivoDoErro(aErr) });
          continue;
        }
        atualizados++;
        if (c.reativa) reativados++;
      }

      return json({
        ok: true,
        recebidos: lista.length,
        criados,
        atualizados,
        reativados,
        inalterados,
        recusados,
      });
    }

    // ------------------------------------------------------------------
    // Leitura. A checagem do compartilhamento fica antes das duas acoes, num
    // lugar so, para uma terceira acao de leitura nao nascer sem ela.
    if (acao === "metricas" || acao === "atendimentos") {
      const { data: cfg, error: cfgErr } = await admin
        .from("integration_settings")
        .select("share_metrics")
        .eq("tenant_id", tenantId)
        .eq("provider", "doctorsaas")
        .maybeSingle();
      // Erro aqui e quase sempre a migration que ainda nao subiu (coluna
      // ausente). Responder "desligado" esconderia isso de quem esta testando.
      if (cfgErr) {
        console.error("doctorsaas_share_metrics", cfgErr.code, cfgErr.message);
        return json({ error: "falha_ao_ler_configuracao" }, 500);
      }
      if (cfg?.share_metrics !== true) {
        return json(
          {
            error: "metricas_desligadas",
            detalhe:
              "A empresa não liberou as métricas para o DoctorSaaS. Um administrador liga em Integrações, no painel do AcessoFast.",
          },
          403,
        );
      }
    }

    // ------------------------------------------------------------------
    if (acao === "metricas") {
      const dias = inteiroEntre(body?.dias, 1, MAX_DIAS, 30);

      let partes: ParteMetrica[] = [...PARTES_METRICAS];
      if (body?.partes !== undefined) {
        const pedidas = Array.isArray(body.partes) ? body.partes.map(String) : null;
        const validas =
          pedidas !== null &&
          pedidas.length > 0 &&
          pedidas.every((p: string) => (PARTES_METRICAS as readonly string[]).includes(p));
        if (!validas) return json({ error: "partes_invalido", aceitas: PARTES_METRICAS }, 400);
        partes = PARTES_METRICAS.filter((p) => pedidas!.includes(p));
      }

      const args = { p_tenant: tenantId, p_dias: dias };

      // Pagina pelo que VEIO, nao pelo tamanho pedido: se o teto de linhas da
      // API for menor que a pagina, parar em "veio menos que pedi" cortaria a
      // lista calado — o tropeco das listas de 1000 linhas do painel.
      const TETO_LINHAS = 20000;
      const todasAsLinhas = async (fn: string) => {
        const linhas: unknown[] = [];
        while (linhas.length < TETO_LINHAS) {
          const { data, error } = await admin
            .rpc(fn, args)
            .range(linhas.length, linhas.length + 999);
          if (error) throw new Error(`${fn}: ${error.code ?? "?"} ${error.message}`);
          const pagina = (data ?? []) as unknown[];
          if (pagina.length === 0) return { linhas, truncado: false };
          linhas.push(...pagina);
        }
        // Bateu no teto: uma linha a mais diz se ha mesmo o que faltou.
        const { data: sobra } = await admin.rpc(fn, args).range(TETO_LINHAS, TETO_LINHAS);
        return {
          linhas: linhas.slice(0, TETO_LINHAS),
          truncado: ((sobra ?? []) as unknown[]).length > 0,
        };
      };

      const resposta: Record<string, unknown> = {
        ok: true,
        dias,
        // "dias" sao dias de calendario em Brasilia, contando hoje — a mesma
        // janela do painel. Em UTC o fim do dia cai 3 horas antes.
        fuso: "America/Sao_Paulo",
        gerado_em: new Date().toISOString(),
      };
      const truncado: Record<string, boolean> = {};

      try {
        await Promise.all(
          partes.map(async (p) => {
            if (p === "resumo") {
              // Agregado sem GROUP BY: sempre exatamente uma linha.
              const { data, error } = await admin.rpc("ops_resumo", args).single();
              if (error) throw new Error(`ops_resumo: ${error.code ?? "?"} ${error.message}`);
              resposta.resumo = data;
              return;
            }
            const r = await todasAsLinhas(`ops_${p}`);
            resposta[p] = r.linhas;
            if (r.truncado) truncado[p] = true;
          }),
        );
      } catch (e) {
        console.error("doctorsaas_metricas", String(e));
        return json({ error: "falha_ao_ler_metricas" }, 500);
      }

      if (Object.keys(truncado).length > 0) resposta.truncado = truncado;
      return json(resposta);
    }

    // ------------------------------------------------------------------
    if (acao === "atendimentos") {
      const de = lerData(body?.de);
      const ate = lerData(body?.ate);
      if (de === null || ate === null) {
        return json(
          { error: "data_invalida", detalhe: "Use ISO 8601, por exemplo 2026-12-01T00:00:00-03:00." },
          400,
        );
      }
      const desde = de ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      if (ate && ate.getTime() <= desde.getTime()) {
        return json({ error: "periodo_invalido", detalhe: "'ate' precisa ser depois de 'de'." }, 400);
      }

      let apos: { inicio: string; id: string } | null = null;
      if (body?.depois !== undefined && body?.depois !== null && body?.depois !== "") {
        apos = decodificarCursor(String(body.depois));
        if (!apos) return json({ error: "cursor_invalido" }, 400);
      }

      const limite = inteiroEntre(body?.limite, 1, MAX_LIMITE_ATENDIMENTOS, 200);

      const { data, error } = await admin.rpc("integracao_atendimentos", {
        p_tenant: tenantId,
        p_de: desde.toISOString(),
        p_ate: ate ? ate.toISOString() : null,
        // O inicio do cursor vai como o banco devolveu, em texto: passar por
        // Date cortaria os microssegundos, e o atendimento do limite da pagina
        // apareceria de novo na seguinte.
        p_apos_inicio: apos?.inicio ?? null,
        p_apos_id: apos?.id ?? null,
        p_limite: limite,
      });
      if (error) {
        console.error("doctorsaas_atendimentos", error.code, error.message);
        return json({ error: "falha_ao_ler_atendimentos" }, 500);
      }

      const linhas = (data ?? []) as LinhaAtendimento[];
      const ultima = linhas[linhas.length - 1];
      return json({
        ok: true,
        atendimentos: linhas.map(formatarAtendimento),
        // Pagina cheia = pode haver mais. Na ultima pagina exata, a proxima
        // chamada volta vazia e com proximo null — custa uma chamada, nunca
        // uma linha.
        proximo: linhas.length === limite && ultima ? codificarCursor(ultima.inicio, ultima.id) : null,
      });
    }

    return json(
      {
        error: "acao_desconhecida",
        acoes: ["vincular_conversa", "sincronizar_clientes", "metricas", "atendimentos"],
      },
      400,
    );
  } catch (e) {
    console.error("doctorsaas_api_internal", String(e));
    return json({ error: "internal_error" }, 500);
  }
});
