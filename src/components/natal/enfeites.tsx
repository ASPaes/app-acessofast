import { useState } from "react";
import { ChevronDown, ChevronUp, TreePine } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  PECAS_DO_NATAL,
  ligarPeca,
  mudarNatal,
  saudacaoDaEpoca,
  useNatal,
  type DiaSimulado,
} from "@/lib/natal";
import { cn } from "@/lib/utils";

// Enfeites do tema de Natal (ver lib/natal.ts). Tudo é decoração: aria-hidden,
// sem clique, e atrás do conteúdo ou em cima de borda, nunca por cima de dado.
//
// Desempenho (o site já travou com enfeite animado, out/2026): o que se mexe é
// sempre uma camada inteira, por transform ou opacity, que a placa de vídeo faz
// sem redesenhar nada. Os desenhos são SVG fixos, montados uma vez ao carregar o
// módulo, e quem pediu menos movimento vê tudo parado (styles.css).

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** Sorteio com semente: a neve sai igual em toda abertura (e no servidor). */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---- neve ----

type Azulejo = {
  lado: number;
  flocos: number;
  raio: [number, number];
  opacidade: [number, number];
  cristais: number;
  semente: number;
};

/**
 * Um quadrado de neve que se repete sem emenda: floco que encosta na borda é
 * desenhado também do outro lado, então a costura não aparece.
 */
function azulejoDeNeve({ lado, flocos, raio, opacidade, cristais, semente }: Azulejo) {
  const r = sorteio(semente);
  const entre = ([a, b]: [number, number]) => a + r() * (b - a);
  const repetir = (x: number, y: number, alcance: number, desenho: (x: number, y: number) => string) => {
    let s = "";
    for (const dx of [-lado, 0, lado])
      for (const dy of [-lado, 0, lado]) {
        const px = x + dx;
        const py = y + dy;
        if (px + alcance < 0 || px - alcance > lado || py + alcance < 0 || py - alcance > lado) continue;
        s += desenho(px, py);
      }
    return s;
  };
  let corpo = "";
  for (let i = 0; i < flocos; i++) {
    const x = r() * lado;
    const y = r() * lado;
    const k = entre(raio);
    const o = entre(opacidade);
    corpo += repetir(
      x,
      y,
      k,
      (px, py) =>
        `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${k.toFixed(2)}" fill="url(#f)" opacity="${o.toFixed(2)}"/>`,
    );
  }
  // Uns poucos cristais de seis pontas, para a neve ler como neve e não como poeira.
  for (let i = 0; i < cristais; i++) {
    const x = r() * lado;
    const y = r() * lado;
    const k = 4.5 + r() * 2.5;
    const giro = r() * 60;
    corpo += repetir(x, y, k + 1, (px, py) => {
      // seis braços, cada um com um par de raminhos perto da ponta
      const f = (n: number) => n.toFixed(1);
      let d = "";
      for (let a = 0; a < 6; a++) {
        const ang = ((giro + a * 60) * Math.PI) / 180;
        const ex = px + Math.cos(ang) * k;
        const ey = py + Math.sin(ang) * k;
        d += `M${f(px)} ${f(py)}L${f(ex)} ${f(ey)}`;
        const mx = px + Math.cos(ang) * k * 0.6;
        const my = py + Math.sin(ang) * k * 0.6;
        for (const lado of [-1, 1]) {
          const ra = ang + (lado * Math.PI) / 4;
          d += `M${f(mx)} ${f(my)}L${f(mx + Math.cos(ra) * k * 0.38)} ${f(my + Math.sin(ra) * k * 0.38)}`;
        }
      }
      return `<path d="${d}" stroke="#fff" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".7"/>`;
    });
  }
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}"><defs><radialGradient id="f"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>${corpo}</svg>`,
  );
}

const NEVE_LONGE = azulejoDeNeve({
  lado: 300,
  flocos: 34,
  raio: [0.9, 1.9],
  opacidade: [0.3, 0.75],
  cristais: 0,
  semente: 11,
});
const NEVE_PERTO = azulejoDeNeve({
  lado: 420,
  flocos: 13,
  raio: [2, 3.4],
  opacidade: [0.55, 0.95],
  cristais: 3,
  semente: 29,
});

/** Neve caindo atrás de tudo. Duas camadas: a de longe, miúda e lenta; a de perto, maior. */
export function Neve() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div
        className="natal-neve-camada natal-neve-longe"
        style={{ backgroundImage: NEVE_LONGE, top: -300, backgroundSize: "300px 300px" }}
      />
      <div
        className="natal-neve-camada natal-neve-perto"
        style={{ backgroundImage: NEVE_PERTO, top: -420, backgroundSize: "420px 420px" }}
      />
    </div>
  );
}

/** Brilho quente das luzes no alto e um toque de vermelho e verde nos cantos de baixo. */
export function BrilhoDeNatal() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        backgroundImage: [
          "radial-gradient(1100px 240px at 55% 0%, rgba(255, 196, 61, 0.09), transparent 70%)",
          "radial-gradient(900px 560px at 0% 104%, rgba(255, 75, 92, 0.10), transparent 64%)",
          "radial-gradient(900px 560px at 100% 104%, rgba(52, 209, 122, 0.08), transparent 64%)",
        ].join(","),
      }}
    />
  );
}

// ---- pisca-pisca ----
// Um trecho de 128 px de fio com quatro lâmpadas, repetido na largura da barra.
// As lâmpadas se revezam em dois circuitos (vermelho e amarelo × verde e azul),
// como pisca-pisca de verdade: são só duas camadas acendendo e apagando.

const LARGURA_FIO = 128;
const ALTURA_FIO = 28;
const LAMPADAS = [
  { x: 16, acesa: "#ff4b5c", apagada: "#7d2531", circuito: "a", giro: -10 },
  { x: 48, acesa: "#34d17a", apagada: "#1d5e3e", circuito: "b", giro: 8 },
  { x: 80, acesa: "#ffc43d", apagada: "#7a5d1c", circuito: "a", giro: -6 },
  { x: 112, acesa: "#4ea1ff", apagada: "#23497d", circuito: "b", giro: 10 },
] as const;
/** Altura do fio em cada ponto: curva que cede no meio do trecho. */
const fioEm = (x: number) => {
  const t = x / LARGURA_FIO;
  return 4 + 24 * t * (1 - t);
};

function desenhoDasLuzes(qual: "base" | "a" | "b") {
  let s = "";
  if (qual === "base") {
    s += `<path d="M0 4Q64 16 128 4" fill="none" stroke="#16281f" stroke-width="1.8"/>`;
    s += `<path d="M0 3.2Q64 15.2 128 3.2" fill="none" stroke="#3d5a49" stroke-width=".6" opacity=".7"/>`;
  }
  for (const l of LAMPADAS) {
    const y = fioEm(l.x);
    const cy = y + 9;
    if (qual === "base") {
      s += `<g transform="rotate(${l.giro} ${l.x} ${y})"><rect x="${l.x - 2}" y="${y - 0.5}" width="4" height="4.5" rx="1" fill="#2a3b33"/><ellipse cx="${l.x}" cy="${cy}" rx="3.7" ry="5.3" fill="${l.apagada}"/></g>`;
    } else if (l.circuito === qual) {
      s += `<circle cx="${l.x}" cy="${cy}" r="12" fill="url(#h${l.x})"/>`;
      s += `<g transform="rotate(${l.giro} ${l.x} ${y})"><ellipse cx="${l.x}" cy="${cy}" rx="3.7" ry="5.3" fill="${l.acesa}"/><ellipse cx="${l.x - 1.1}" cy="${cy - 1.8}" rx="1.1" ry="1.9" fill="#fff" opacity=".75"/></g>`;
    }
  }
  const halos =
    qual === "base"
      ? ""
      : LAMPADAS.filter((l) => l.circuito === qual)
          .map(
            (l) =>
              `<radialGradient id="h${l.x}"><stop offset="0" stop-color="${l.acesa}" stop-opacity=".6"/><stop offset=".4" stop-color="${l.acesa}" stop-opacity=".22"/><stop offset="1" stop-color="${l.acesa}" stop-opacity="0"/></radialGradient>`,
          )
          .join("");
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA_FIO}" height="${ALTURA_FIO}"><defs>${halos}</defs>${s}</svg>`,
  );
}

const LUZES = {
  base: desenhoDasLuzes("base"),
  a: desenhoDasLuzes("a"),
  b: desenhoDasLuzes("b"),
};

/** Fio de pisca-pisca pendurado na borda de baixo da barra de cima (que precisa ser `relative`). */
export function PiscaPisca() {
  const camada = (imagem: string, classe?: string) => (
    <div
      className={cn("absolute inset-0", classe)}
      style={{
        backgroundImage: imagem,
        backgroundRepeat: "repeat-x",
        backgroundSize: `${LARGURA_FIO}px ${ALTURA_FIO}px`,
      }}
    />
  );
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0"
      style={{ top: "calc(100% - 4px)", height: ALTURA_FIO }}
    >
      {camada(LUZES.base)}
      {camada(LUZES.a, "natal-luzes-a")}
      {camada(LUZES.b, "natal-luzes-b")}
    </div>
  );
}

// ---- gorro da logo ----

/** Gorrinho de Papai Noel para pôr em cima de um ícone (posição e tamanho vêm de fora). */
export function GorroPequeno({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 34" className={cn("pointer-events-none", className)} aria-hidden>
      <defs>
        <linearGradient id="natal-gorro-pano" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a5f" />
          <stop offset="1" stopColor="#b3121d" />
        </linearGradient>
      </defs>
      <path d="M5 25C6 12 15 3 26 4C33 5 37 11 36 18C33 14 29 13 26 15L31 25Z" fill="url(#natal-gorro-pano)" />
      <rect x="2" y="22" width="32" height="9" rx="4.5" fill="#f4f7fc" />
      <rect x="2" y="27" width="32" height="4" rx="2" fill="#cdd6e4" opacity=".7" />
      <circle cx="36" cy="19" r="4.3" fill="#f4f7fc" />
    </svg>
  );
}

// ---- neve acumulada no pé do menu ----

export function MonteDeNeve({ recolhido }: { recolhido: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none relative h-16 w-full">
      <svg
        viewBox="0 0 224 64"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-12 w-full"
      >
        <defs>
          <linearGradient id="natal-monte" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#eef4ff" stopOpacity=".95" />
            <stop offset="1" stopColor="#b9c9e4" stopOpacity=".55" />
          </linearGradient>
        </defs>
        <path d="M0 40C30 26 56 30 84 38C112 46 140 24 176 28C198 30 212 36 224 34V64H0Z" fill="#9fb3d6" opacity=".35" />
        <path d="M0 48C34 36 70 40 104 46C138 52 170 38 224 44V64H0Z" fill="url(#natal-monte)" />
      </svg>
      {!recolhido && (
        <svg viewBox="0 0 40 52" className="absolute bottom-5 left-5 w-8">
          {/* pinheirinho com estrela */}
          <rect x="17.5" y="40" width="5" height="8" rx="1" fill="#6b4a2b" />
          <path d="M20 8L33 26H26L36 40H4L14 26H7Z" fill="#1f8a4c" />
          <path d="M20 8L27 18H22L29 28H20Z" fill="#2fae64" opacity=".8" />
          <path d="M8 34Q20 38 32 32" fill="none" stroke="#ffc43d" strokeWidth="1.2" />
          <circle cx="13" cy="30" r="1.6" fill="#ff4b5c" />
          <circle cx="25" cy="23" r="1.5" fill="#4ea1ff" />
          <circle cx="27" cy="35" r="1.6" fill="#ffc43d" />
          <path d="M20 1.5L21.6 5.2 25.4 5.5 22.5 8 23.4 11.8 20 9.8 16.6 11.8 17.5 8 14.6 5.5 18.4 5.2Z" fill="#ffd34d" />
        </svg>
      )}
    </div>
  );
}

// ---- caixa da prévia (só no localhost) ----

const DIAS: { id: DiaSimulado; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "natal", rotulo: "24/12" },
  { id: "ano-novo", rotulo: "31/12" },
];

/**
 * Painel de controle da prévia: liga e desliga cada enfeite para comparar. Só
 * existe no servidor de desenvolvimento (import.meta.env.DEV); não vai para o
 * painel publicado.
 */
export function PreviaDoNatal() {
  const natal = useNatal();
  const [aberta, setAberta] = useState(true);
  return (
    <div className="fixed bottom-4 right-4 z-[60] w-[290px] rounded-xl border border-white/10 bg-[var(--af-glass-float)] text-[13px] shadow-[0_24px_64px_-16px_rgb(2_6_16/85%)]">
      <button
        type="button"
        onClick={() => setAberta((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium"
      >
        <TreePine className="h-4 w-4 text-[#34d17a]" />
        Prévia: tema de Natal
        {aberta ? (
          <ChevronDown className="ml-auto h-4 w-4 text-text-dim" />
        ) : (
          <ChevronUp className="ml-auto h-4 w-4 text-text-dim" />
        )}
      </button>
      {aberta && (
        <div className="space-y-3 border-t border-white/10 px-3 pb-3 pt-2.5">
          <label className="flex items-center justify-between gap-3">
            <span className="font-medium">Tema de Natal</span>
            <Switch checked={natal.ativo} onCheckedChange={(v) => mudarNatal({ tema: v })} />
          </label>
          <div className={cn("space-y-2", !natal.ativo && "pointer-events-none opacity-40")}>
            {PECAS_DO_NATAL.map((p) => (
              <label key={p.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block">{p.rotulo}</span>
                  <span className="block text-[11px] text-text-dim">{p.detalhe}</span>
                </span>
                <Switch
                  checked={!natal.escolhas.desligadas.includes(p.id)}
                  onCheckedChange={(v) => ligarPeca(p.id, v)}
                />
              </label>
            ))}
            <div>
              <div className="mb-1 text-[11px] text-text-dim">
                Simular o dia (saudação: “{saudacaoDaEpoca(natal)}”)
              </div>
              <div className="flex gap-1">
                {DIAS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => mudarNatal({ dia: d.id })}
                    className={cn(
                      "flex-1 rounded-md border px-2 py-1 text-[12px]",
                      natal.escolhas.dia === d.id
                        ? "border-primary/60 bg-primary/15 text-foreground"
                        : "border-white/10 text-muted-foreground hover:bg-surface-hover",
                    )}
                  >
                    {d.rotulo}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="text-[11px] leading-snug text-text-dim">
            No painel publicado o tema liga sozinho em 1º/12, sai em 1º/1 e esta caixa não aparece.
          </p>
        </div>
      )}
    </div>
  );
}
