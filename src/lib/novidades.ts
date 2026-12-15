// ---------------------------------------------------------------------------
// Notas de atualizacao do AcessoFast ("Novidades", no topo do painel).
//
// POR QUE AQUI, E NAO NUMA TABELA: a nota entra no MESMO commit da funcionalidade.
// O cliente ve a nota exatamente quando o Lovable publica o que ela anuncia — nem
// antes (nota de algo que ainda nao existe), nem depois (recurso sem aviso).
//
// REGRA: toda mudanca que o usuario percebe, ao entrar na main, ganha uma entrada
// aqui, no topo da lista. Texto para o cliente: o que mudou e onde encontrar, sem
// nome de tabela, funcao ou servidor. Correcao interna que ninguem ve nao entra.
//
// `para` limita quem ve a nota:
//   todos       qualquer usuario de empresa (e a plataforma)
//   admin       administrador da empresa (e a plataforma) — telas que o tecnico nao tem
//   plataforma  so a equipe AcessoFast (super_admin)
// ---------------------------------------------------------------------------

export type TipoNovidade = "novo" | "melhoria" | "correcao";
export type PublicoNovidade = "todos" | "admin" | "plataforma";

export type Novidade = {
  /** Dia em que foi publicado, AAAA-MM-DD. */
  data: string;
  tipo: TipoNovidade;
  titulo: string;
  descricao: string;
  para: PublicoNovidade;
};

export const NOVIDADES: Novidade[] = [
  {
    data: "2026-12-15",
    tipo: "melhoria",
    titulo: "Atualizações: Windows e Mac",
    descricao:
      'Na tela Atualizações, cada versão diz se é "Windows e Mac" ou "só Windows", e a confirmação de liberar avisa se os Macs recebem. Liberar uma versão com Mac atualiza os dois de uma vez; sem ela, os Macs ficam onde estão. Em Testar em um computador, os Macs aparecem marcados e só aceitam versão que tenha a do Mac.',
    para: "plataforma",
  },
  {
    data: "2026-12-08",
    tipo: "novo",
    titulo: "Métricas de atendimento no DoctorSaaS",
    descricao:
      "Em Integrações, o administrador pode liberar as métricas para o DoctorSaaS: os mesmos números de Operação do Dashboard (acessos, horas, técnicos, computadores) e a lista de atendimentos com técnico, computador, cliente e duração. Vem desligado, e desligar corta a leitura na hora. O IP do técnico não é enviado.",
    para: "admin",
  },
  {
    data: "2026-12-07",
    tipo: "correcao",
    titulo: "Cupom agora soma com o preço de lançamento",
    descricao:
      "O desconto do cupom passa a entrar em cima do preço de lançamento, tanto no site quanto ao contratar pelo painel (Financeiro, Escolha seu plano). Antes valia só o maior dos dois, e um cupom menor que o desconto de lançamento não mudava o valor. A tela de planos já mostra o preço com os dois descontos.",
    para: "admin",
  },
  {
    data: "2026-12-03",
    tipo: "correcao",
    titulo: "Versão do agente: Mac separado do Windows",
    descricao:
      "Na tela Dispositivos, a coluna Agente compara cada computador só com os do mesmo sistema. O Mac de teste, com agente mais novo, estava sendo contado como Windows e pintava de laranja os Windows que já estavam na última versão.",
    para: "plataforma",
  },
  {
    data: "2026-12-02",
    tipo: "novo",
    titulo: "Plano pago por boleto",
    descricao:
      "No Financeiro, aba Boletos, dá para gerar o boleto de um plano para o cliente que só paga assim: mensal (um boleto por mês, gerado e enviado sozinho) ou anual. O boleto não aparece no site nem no checkout. Quando o banco compensa, a conta é liberada sozinha, e a lista mostra cada boleto como aguardando, pago ou vencido, com o link para mandar ao cliente.",
    para: "plataforma",
  },
  {
    data: "2026-12-02",
    tipo: "correcao",
    titulo: "Fim do falso aviso de coletor parado",
    descricao:
      "A indicação de servidor no topo do painel às vezes ficava amarela com Coletor parado há 65s mesmo com tudo funcionando, porque o limite do aviso era menor que o intervalo normal de coleta. Agora o aviso só aparece quando a coleta realmente falha duas vezes seguidas.",
    para: "plataforma",
  },
  {
    data: "2026-12-01",
    tipo: "novo",
    titulo: "O painel entrou no clima de Natal",
    descricao:
      "Até 31 de dezembro o painel ganha neve caindo no fundo, pisca-pisca na barra de cima, neve na borda dos cartões e o Otto de gorro de Papai Noel. A saudação da Visão geral também muda: Boas festas em dezembro, Feliz Natal nos dias 24 e 25 e Feliz Ano Novo de 26 a 31. No dia 1º de janeiro tudo volta ao normal sozinho.",
    para: "todos",
  },
  {
    data: "2026-11-26",
    tipo: "melhoria",
    titulo: "Cobranças do AcessoFast identificadas no Asaas",
    descricao:
      "Os clientes do AcessoFast passam a ficar no grupo AcessoFast do Asaas, e as cobranças recebem a descrição do produto, do plano e da parcela, por exemplo AcessoFast Team · Plano mensal ou AcessoFast · Pacote de 50 créditos. Assim elas não se confundem com as vendas de outros produtos na mesma conta. O Asaas só deixa editar cobrança pendente ou vencida: a parcela de cartão, que já nasce confirmada, pode continuar com a descrição antiga, mas aparece no filtro pelo grupo.",
    para: "plataforma",
  },
  {
    data: "2026-11-26",
    tipo: "novo",
    titulo: "Grupo do AcessoFast no WhatsApp",
    descricao:
      "Depois de pagar o plano ou comprar créditos, a tela de pagamento confirmado traz o convite para o grupo do AcessoFast no WhatsApp. É só clicar em Entrar no grupo para entrar direto.",
    para: "admin",
  },
  {
    data: "2026-11-26",
    tipo: "correcao",
    titulo: "Empresas mostra quais contas estão suspensas",
    descricao:
      "Em Empresas, a coluna Status passa a mostrar o selo vermelho suspensa nas contas com o acesso remoto bloqueado, seja porque o teste grátis acabou sem contratação, seja porque a fatura venceu além da carência. Antes elas apareciam como ativa. O selo do teste também mudou: depois do fim, ele mostra teste encerrado e a data, em vez de continuar com teste até.",
    para: "plataforma",
  },
  {
    data: "2026-11-25",
    tipo: "correcao",
    titulo: "Aviso certo ao adicionar um computador que já está no painel",
    descricao:
      "Ao adicionar um computador que já está cadastrado, em Dispositivos ou em Conectar, a mensagem agora diz com que nome ele está no painel, em vez de dizer que ele ainda não apareceu. Isso acontece quando o computador entrou sozinho, ao ser acessado pelo ID. Se ele estiver inativo, a mensagem explica como reativar.",
    para: "todos",
  },
  {
    data: "2026-11-24",
    tipo: "novo",
    titulo: "Logo da sua empresa no AcessoFast dos clientes",
    descricao:
      "Em Configurações, envie a logo da sua empresa. Ela aparece no AcessoFast instalado nos computadores dos seus clientes, junto do ID, e chega a todos eles em alguns minutos, sem reinstalar nada. Quando o técnico conecta pelo painel ou pelo app, o cliente vê a logo na janela de acesso; quem tenta entrar por fora não ganha a logo, e o cliente vê um aviso de que o pedido não veio da sua empresa. Disponível nos planos pagos e no teste grátis.",
    para: "admin",
  },
  {
    data: "2026-11-06",
    tipo: "novo",
    titulo: "Dias grátis ao alterar o plano de uma conta",
    descricao:
      "Em Empresas, Alterar plano ganhou o campo Dias grátis. Preencha para a conta usar o plano de graça, em teste, até a data mostrada logo abaixo do campo; depois disso o acesso remoto é bloqueado até ela assinar. A conta passa a aparecer com o selo teste e a data de fim, e o cliente vê a contagem dos dias no topo do painel. Conta pagante ou isenta não recebe dias grátis.",
    para: "plataforma",
  },
  {
    data: "2026-11-03",
    tipo: "melhoria",
    titulo: "Auditoria mostra de qual computador veio cada acesso",
    descricao:
      "Na Auditoria, a coluna Quem acessou passa a mostrar o técnico e o computador de onde ele conectou. Quando o acesso é aberto direto pelo ID, sem o pedido de acesso, aparece o nome do computador. Se ele não for da sua empresa, aparece o aviso Computador de fora, com o ID dele. Vale para os acessos feitos a partir de agora.",
    para: "admin",
  },
  {
    data: "2026-11-03",
    tipo: "correcao",
    titulo: "Conta com acesso bloqueado não adiciona computadores novos",
    descricao:
      "Enquanto a conta estiver sem plano ativo ou inativa, não dá para adicionar computadores novos, em Dispositivos, em Conectar ou pelo aplicativo. Os computadores já cadastrados continuam na lista. Assim que o plano for contratado ou o pagamento confirmado, é só adicionar normalmente.",
    para: "todos",
  },
  {
    data: "2026-10-28",
    tipo: "melhoria",
    titulo: "Financeiro mostra quanto cada conta pagou, e Empresas separa pagantes",
    descricao:
      "No Financeiro, a lista de contas ganhou o valor do contrato com a forma de pagamento (por exemplo, 3x de R$ 1.257,20 no cartão) e o total já pago. A nova aba Pagamentos lista cada pagamento com valor, valor depois da taxa e o dia em que cai na conta, e o cartão Pago em 30 dias soma o que os clientes pagaram no período. Em Empresas, escolha ver todas as contas, só as pagantes ou só as não pagantes; cada conta mostra se é pagante, isenta ou está sem cobrança.",
    para: "plataforma",
  },
  {
    data: "2026-10-28",
    tipo: "melhoria",
    titulo: "Auditoria mostra só os acessos que chegaram à máquina",
    descricao:
      "Clicar em Conectar numa máquina que não respondeu, desligada por exemplo, não aparece mais na Auditoria como sessão que falhou, inclusive nas tentativas antigas. A Auditoria lista só os acessos que de fato aconteceram, e o filtro de status fica com Ativas e Encerradas. Se o clique tinha usado um acesso gratuito ou um crédito, ele continua sendo devolvido.",
    para: "todos",
  },
  {
    data: "2026-10-27",
    tipo: "correcao",
    titulo: "Clique repetido em Conectar não aparece mais como falha",
    descricao:
      "Clicar em Conectar mais de uma vez na mesma máquina, antes de a conexão abrir, agora conta como um acesso só. Na Auditoria, essas tentativas repetidas deixam de aparecer como sessões que falharam, inclusive as antigas, e o filtro Que falharam mostra apenas as conexões que de fato não chegaram à máquina.",
    para: "todos",
  },
  {
    data: "2026-10-27",
    tipo: "novo",
    titulo: "Comissão de revendedor em porcentagem",
    descricao:
      "Em Indicações, ao cadastrar ou editar um revendedor, escolha entre valor fixo por venda ou uma porcentagem do valor contratado (no plano anual, do valor do ano). A comissão de cada revendedor aparece na lista e na ficha dele, e cada venda mostra quanto rendeu.",
    para: "plataforma",
  },
  {
    data: "2026-10-27",
    tipo: "melhoria",
    titulo: "Filtro por status na Auditoria",
    descricao:
      "Na Auditoria, ao lado do filtro de origem, escolha ver só as sessões ativas, as encerradas ou as que falharam. Com Ativas, você vê na hora quais atendimentos estão em andamento.",
    para: "todos",
  },
  {
    data: "2026-10-26",
    tipo: "novo",
    titulo: "Indicações: link próprio para revendedores",
    descricao:
      "Nova tela Indicações, no grupo Plataforma. O revendedor se cadastra sozinho em acessofast.com.br/revendedor, com WhatsApp, chave Pix e senha, e espera a aprovação de vocês: o site promete resposta em até 1 dia útil, e o número de cadastros pendentes aparece no menu, ao lado de Indicações. Aprovado, ele ganha um link próprio para divulgar o AcessoFast; também dá para cadastrar pela tela. Ela mostra quantas pessoas abriram o link de cada um, quantas se cadastraram e quantas fecharam. Cada empresa que paga o primeiro plano rende R$ 50 de comissão, somada por mês para pagar até o dia 30; é ali que você marca a comissão como paga. O revendedor entra na área dele com WhatsApp e senha e vê apenas quantas vendas fez.",
    para: "plataforma",
  },
  {
    data: "2026-10-26",
    tipo: "melhoria",
    titulo: "Avisos mais claros no app do celular",
    descricao:
      "No app AcessoFast para Android, ao conectar pela lista da empresa, o técnico vê por que o acesso foi recusado: conta sem plano ativo ou mais usuários ativos do que o plano permite, e o que o administrador precisa fazer no painel. O celular acessado também passa a seguir as mesmas regras do computador, como o horário de acesso da empresa e o limite de 2 horas do plano gratuito.",
    para: "todos",
  },
  {
    data: "2026-10-23",
    tipo: "correcao",
    titulo: "Receita contratada pelo valor que cada conta paga",
    descricao:
      "No Financeiro da plataforma, a receita soma o que cada conta paga de verdade, com a oferta de lançamento ou o cupom que ela usou, e não mais o preço de tabela. Quem paga o plano anual agora conta como pagante pelo ano inteiro, em vez de aparecer em Sem cobrança. O cartão Em atraso também volta a somar as contas com cobrança vencida.",
    para: "plataforma",
  },
  {
    data: "2026-10-23",
    tipo: "correcao",
    titulo: "Preço de lançamento também na contratação pelo painel",
    descricao:
      "Ao contratar ou trocar de plano pelo painel, você paga o mesmo preço de lançamento anunciado no site, com o preço de tabela riscado ao lado e por quanto tempo o desconto vale. No Financeiro, o quadro Plano mostra quanto a sua empresa paga hoje.",
    para: "admin",
  },
  {
    data: "2026-10-23",
    tipo: "melhoria",
    titulo: "Plano com menos vagas do que a sua equipe",
    descricao:
      "Agora dá para contratar um plano com menos usuários do que a empresa tem ativos. Depois do pagamento, o painel pede ao administrador para escolher quem continua. Os demais ficam bloqueados, sem nada apagado, e podem ser reativados em Usuários quando houver vaga. Até essa escolha, os acessos remotos da empresa ficam pausados.",
    para: "admin",
  },
  {
    data: "2026-10-23",
    tipo: "novo",
    titulo: "Prazo para contratar o plano no topo do painel",
    descricao:
      "Se a sua empresa ainda não contratou um plano, o topo do painel mostra quantos dias faltam para contratar e a data em que o acesso remoto será bloqueado sem a contratação. A contagem atualiza todo dia. O botão Contratar plano abre a escolha do plano ali mesmo, e o Financeiro mostra a mesma data em Bloqueio em.",
    para: "admin",
  },
  {
    data: "2026-10-22",
    tipo: "novo",
    titulo: "Atualizações: liberar versão nova para os computadores",
    descricao:
      "Na tela Atualizações você vê em que versão do agente e do app está cada computador, testa uma versão nova em um computador escolhido e, quando estiver tudo certo, libera para todas as máquinas com um clique. Escolher uma versão anterior volta todas para ela. Cada liberação fica registrada com quem fez e quando.",
    para: "plataforma",
  },
  {
    data: "2026-10-22",
    tipo: "correcao",
    titulo: "O acesso volta sozinho depois de reiniciar o computador",
    descricao:
      "Reiniciou o computador que estava acessando, pelo Reiniciar do AcessoFast ou pelo menu Iniciar do Windows? O AcessoFast agora fica tentando e volta sozinho para a tela dele assim que ele liga de novo, sem pedir senha. Chega a todos os computadores com a atualização automática do app.",
    para: "todos",
  },
  {
    data: "2026-10-20",
    tipo: "melhoria",
    titulo: "O Otto mostra o status de cada computador",
    descricao:
      "Em Dispositivos, o selo de status agora vem com o Otto: feliz quando o computador está online, ocupado durante um atendimento, em dúvida quando está sem status e dormindo quando está offline. Quando o status muda, ele dá um pulinho para você perceber.",
    para: "todos",
  },
  {
    data: "2026-10-20",
    tipo: "novo",
    titulo: "Conheça o Otto",
    descricao:
      "O AcessoFast agora tem mascote: o Otto, um monitorzinho que muda de cara conforme o que está acontecendo. Ele te cumprimenta no Dashboard com o resumo do momento, mora no canto do topo com atalhos (é só clicar nele), acompanha o Conectar e aparece nos avisos, feliz quando dá certo e triste quando algo falha. Também está no tour de boas-vindas e nas listas vazias.",
    para: "todos",
  },
  {
    data: "2026-10-18",
    tipo: "melhoria",
    titulo: "Novos valores e limites dos planos",
    descricao:
      "Os planos ganharam preços novos: Team (5 usuários, 3 acessos simultâneos por técnico) a R$ 139,90/mês, Business (10 usuários, 5 acessos por técnico) a R$ 209,30/mês e Scale (20 usuários, 10 acessos por técnico) a R$ 377,30/mês, com desconto no pagamento anual. Agora cada técnico tem os seus acessos simultâneos, sem dividir com o resto da equipe. Veja o seu em Financeiro.",
    para: "admin",
  },
  {
    data: "2026-10-01",
    tipo: "novo",
    titulo: "Compra de créditos",
    descricao:
      "Os pacotes de créditos do plano gratuito já podem ser comprados, por Pix ou cartão. Em Financeiro, escolha o pacote e clique em Comprar; o saldo é atualizado assim que o pagamento é confirmado.",
    para: "admin",
  },
  {
    data: "2026-09-29",
    tipo: "novo",
    titulo: "Novidades do AcessoFast",
    descricao:
      "Esta tela. Tudo o que for lançado no AcessoFast aparece aqui, no dia em que entrar no ar. Quando houver algo que você ainda não viu, o botão Novidades ganha um ponto azul.",
    para: "todos",
  },
  {
    data: "2026-09-29",
    tipo: "novo",
    titulo: "Caixa de sugestões",
    descricao:
      "Mande ideias para a equipe do AcessoFast pelo botão Sugestão, no topo do painel. Na aba Enviadas você acompanha o andamento de cada uma e lê a resposta da equipe.",
    para: "todos",
  },
  {
    data: "2026-09-29",
    tipo: "novo",
    titulo: "Triagem das sugestões",
    descricao:
      "Em Plataforma › Sugestões, a equipe lê o que todas as empresas mandaram, muda o status e responde. O menu mostra quantas sugestões novas estão esperando.",
    para: "plataforma",
  },
  {
    data: "2026-09-29",
    tipo: "novo",
    titulo: "Marcadores na janela de atendimento do DoctorSaaS",
    descricao:
      "Na janela aberta pelo DoctorSaaS, cada máquina mostra os marcadores que já tem, e dá para marcar, desmarcar ou criar um marcador ali mesmo. A busca em Ver todas as máquinas também encontra pelo marcador.",
    para: "todos",
  },
  {
    data: "2026-09-28",
    tipo: "novo",
    titulo: "Horário de acesso da empresa",
    descricao:
      "Em Configurações, defina os dias e horários em que os técnicos podem conectar nas máquinas da empresa. Fora do horário, o acesso é barrado, inclusive direto pelo programa AcessoFast. Você escolhe se quem já estava conectado termina o atendimento ou cai na hora. Toda tentativa barrada fica registrada na Auditoria.",
    para: "admin",
  },
  {
    data: "2026-09-18",
    tipo: "correcao",
    titulo: "Status das máquinas mais confiável",
    descricao:
      "O status online ou offline de cada máquina passou a ser decidido num lugar só, e todas as telas mostram a mesma coisa. Acabou o caso de máquina ligada, com técnico conectado, aparecendo como offline.",
    para: "todos",
  },
  {
    data: "2026-08-25",
    tipo: "novo",
    titulo: "Baixar agente no topo do painel",
    descricao:
      "O botão Baixar agente, no canto superior direito, abre a página de download em outra aba. Você manda o link para o cliente sem sair do atendimento.",
    para: "todos",
  },
  {
    data: "2026-08-24",
    tipo: "novo",
    titulo: "Troca de papel dos usuários",
    descricao:
      "Em Usuários, passe o mouse na coluna Papel e clique no lápis para promover ou rebaixar alguém da equipe, sem precisar pedir ao suporte.",
    para: "admin",
  },
  {
    data: "2026-08-21",
    tipo: "melhoria",
    titulo: "Janela do DoctorSaaS: contato sem empresa e cadastro de computador",
    descricao:
      "Quem atende número avulso agora tem duas saídas: Não é empresa, que cadastra o contato só com o nome, ou Ver todas as máquinas, que não grava nada. E dá para cadastrar um computador pelo ID sem sair da janela.",
    para: "todos",
  },
  {
    data: "2026-08-20",
    tipo: "novo",
    titulo: "Integração com o DoctorSaaS",
    descricao:
      "Em Integrações, gere a chave da sua empresa para ligar o AcessoFast ao DoctorSaaS. Com ela, o técnico abre o acesso remoto direto da conversa com o cliente.",
    para: "admin",
  },
  {
    data: "2026-08-19",
    tipo: "melhoria",
    titulo: "Duração dos atendimentos mais fácil de ler",
    descricao:
      "Na Visão geral, a duração mediana deu lugar à duração média, ao lado do P90, que mostra onde estão os atendimentos mais demorados.",
    para: "todos",
  },
];

export function podeVer(para: PublicoNovidade, role: string | null | undefined) {
  if (role === "super_admin") return true;
  if (para === "todos") return true;
  if (para === "admin") return role === "admin";
  return false;
}

// Ultima nota que a pessoa ja viu, por usuario e por navegador. E conveniencia (o
// ponto azul), nao registro: se o navegador perder, o pior caso e o ponto voltar.
const CHAVE_VISTO = (uid: string) => `acessofast:novidades-visto:${uid}`;

export function lerVisto(uid: string): string | null {
  try {
    return localStorage.getItem(CHAVE_VISTO(uid));
  } catch {
    return null;
  }
}

export function marcarVisto(uid: string, chave: string) {
  try {
    localStorage.setItem(CHAVE_VISTO(uid), chave);
  } catch {
    // navegador sem armazenamento: o ponto so volta a aparecer
  }
}
