import { useSyncExternalStore } from "react";

/**
 * Tema de Natal do painel.
 *
 * Liga sozinho de 1º de dezembro a 6 de janeiro (Dia de Reis), pelo calendário de
 * Brasília, e desliga sozinho depois: ninguém precisa lembrar de tirar os enfeites.
 * Cada peça (neve, pisca-pisca, gorro do Otto…) pode ser desligada à parte, e a
 * escolha fica guardada neste navegador.
 *
 * Só o shell autenticado usa isto. O login (auth.tsx, definir-senha.tsx e
 * ParticleBackground.tsx) não recebe enfeite nenhum.
 */

export type PecaDoNatal = "neve" | "luzes" | "gorro" | "cartoes" | "saudacao";

export const PECAS_DO_NATAL: { id: PecaDoNatal; rotulo: string; detalhe: string }[] = [
  { id: "neve", rotulo: "Neve", detalhe: "caindo no fundo e acumulada no menu" },
  { id: "luzes", rotulo: "Pisca-pisca", detalhe: "pendurado na barra de cima" },
  { id: "gorro", rotulo: "Gorro de Papai Noel", detalhe: "no Otto e na logo" },
  { id: "cartoes", rotulo: "Neve nos cartões", detalhe: "na borda de cima de cada cartão" },
  { id: "saudacao", rotulo: "Saudação de fim de ano", detalhe: "no topo da Visão geral" },
];

/** Só para a prévia: ver como fica a saudação em outros dias. */
export type DiaSimulado = "hoje" | "natal" | "ano-novo";

type Escolhas = {
  /** null = pela data (1º/12 a 6/1). */
  tema: boolean | null;
  desligadas: PecaDoNatal[];
  dia: DiaSimulado;
};

export type EstadoDoNatal = {
  ativo: boolean;
  pecas: Record<PecaDoNatal, boolean>;
  dia: number;
  mes: number;
  escolhas: Escolhas;
};

const CHAVE = "af.natal";
const PADRAO: Escolhas = { tema: null, desligadas: [], dia: "hoje" };

const nenhumaPeca = Object.fromEntries(PECAS_DO_NATAL.map((p) => [p.id, false])) as Record<
  PecaDoNatal,
  boolean
>;

/** O que o servidor desenha: nada. Os enfeites entram depois que a página assume no navegador. */
const DESLIGADO: EstadoDoNatal = {
  ativo: false,
  pecas: nenhumaPeca,
  dia: 1,
  mes: 1,
  escolhas: PADRAO,
};

export function diaNoBrasil(d = new Date()) {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "numeric",
    timeZone: "America/Sao_Paulo",
  }).formatToParts(d);
  return {
    dia: Number(partes.find((p) => p.type === "day")?.value ?? 1),
    mes: Number(partes.find((p) => p.type === "month")?.value ?? 1),
  };
}

export function ehEpocaDeNatal({ dia, mes }: { dia: number; mes: number }) {
  return mes === 12 || (mes === 1 && dia <= 6);
}

/** "Boas festas" em dezembro, "Feliz Natal" em 24 e 25, "Feliz Ano Novo" de 26/12 a 6/1. */
export function saudacaoDaEpoca({ dia, mes }: { dia: number; mes: number }) {
  if (mes === 12 && (dia === 24 || dia === 25)) return "Feliz Natal";
  if ((mes === 12 && dia >= 26) || mes === 1) return "Feliz Ano Novo";
  return "Boas festas";
}

function lerEscolhas(): Escolhas {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo) return { ...PADRAO, ...(JSON.parse(salvo) as Partial<Escolhas>) };
  } catch {
    /* sem armazenamento: vale o padrão */
  }
  return PADRAO;
}

function calcular(): EstadoDoNatal {
  const escolhas = lerEscolhas();
  const hoje =
    escolhas.dia === "natal"
      ? { dia: 24, mes: 12 }
      : escolhas.dia === "ano-novo"
        ? { dia: 31, mes: 12 }
        : diaNoBrasil();
  const ativo = escolhas.tema ?? ehEpocaDeNatal(hoje);
  const pecas = Object.fromEntries(
    PECAS_DO_NATAL.map((p) => [p.id, ativo && !escolhas.desligadas.includes(p.id)]),
  ) as Record<PecaDoNatal, boolean>;
  return { ativo, pecas, ...hoje, escolhas };
}

let atual: EstadoDoNatal | null = null;
const ouvintes = new Set<() => void>();

function avisar() {
  atual = null;
  for (const fn of ouvintes) fn();
}

function aoGuardarEmOutraAba(e: StorageEvent) {
  if (e.key === CHAVE) avisar();
}

function assinar(fn: () => void) {
  if (ouvintes.size === 0) window.addEventListener("storage", aoGuardarEmOutraAba);
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
    if (ouvintes.size === 0) window.removeEventListener("storage", aoGuardarEmOutraAba);
  };
}

const foto = () => (atual ??= calcular());
const fotoDoServidor = () => DESLIGADO;

export function useNatal() {
  return useSyncExternalStore(assinar, foto, fotoDoServidor);
}

export function mudarNatal(mudanca: Partial<Escolhas>) {
  const escolhas = { ...lerEscolhas(), ...mudanca };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(escolhas));
  } catch {
    /* sem armazenamento: vale só até recarregar */
  }
  avisar();
}

export function ligarPeca(peca: PecaDoNatal, ligada: boolean) {
  const { desligadas } = lerEscolhas();
  mudarNatal({
    desligadas: ligada ? desligadas.filter((p) => p !== peca) : [...new Set([...desligadas, peca])],
  });
}
