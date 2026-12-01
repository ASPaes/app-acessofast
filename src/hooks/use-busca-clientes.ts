import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Escolha de cliente que busca NO BANCO (public.buscar_clientes), em vez de baixar
// todos os clientes da empresa e filtrar no navegador. Em 01/12/2026 a lista
// completa da Delvale (1.189) vinha cortada em 1000 pela API — os clientes de "S"
// a "Z" não apareciam para escolher. Agora vêm os LIMITE primeiros que casam com o
// que foi digitado, e o total, para a tela avisar quando há mais.
//
// A busca ignora acento, caixa e pontuação no nome (como o filtrarIgnorandoPontuacao
// fazia) e procura os dígitos no CNPJ/CPF quando o termo não tem letra.
//
// A chave começa com "clients_lista" de propósito: as telas que criam ou editam
// cliente já invalidam ["clients_lista", ...], e a busca é refeita junto.

export const LIMITE_BUSCA_CLIENTES = 20;

export type ClienteEncontrado = {
  id: string;
  name: string;
  document: string | null;
  document_type: string | null;
  tenant_id: string;
};

export function useBuscaClientes({
  empresa,
  termo,
  soAtivos = false,
  habilitado = true,
}: {
  /** Nulo = todas as empresas que a RLS deixa ver (o /conectar). */
  empresa?: string | null;
  termo: string;
  soAtivos?: boolean;
  habilitado?: boolean;
}) {
  // Espera a pessoa parar de digitar: uma consulta por pausa, não por tecla.
  const [termoAplicado, setTermoAplicado] = useState(termo);
  useEffect(() => {
    const t = setTimeout(() => setTermoAplicado(termo), 250);
    return () => clearTimeout(t);
  }, [termo]);
  const busca = termoAplicado.trim();

  return useQuery({
    queryKey: ["clients_lista", empresa ?? null, "busca", busca, soAtivos],
    enabled: habilitado,
    // Enquanto a nova busca não volta, a lista anterior fica (não pisca vazia).
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("buscar_clientes", {
        p_empresa: empresa ?? undefined,
        p_busca: busca || undefined,
        p_so_ativos: soAtivos,
        p_limite: LIMITE_BUSCA_CLIENTES,
      });
      if (error) throw error;
      const clientes = (data ?? []) as unknown as (ClienteEncontrado & { total: number })[];
      return { clientes: clientes as ClienteEncontrado[], total: Number(clientes[0]?.total ?? 0) };
    },
  });
}
