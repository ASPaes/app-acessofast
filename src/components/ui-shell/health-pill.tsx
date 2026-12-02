import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusDot } from "@/components/ui-shell/status-dot";

// O coletor da VPS grava uma linha a cada ~61s. Com limite de 60s a pilula
// piscava "Coletor parado" em quase todo ciclo, logo antes da linha nova chegar
// (e a consulta a cada 30s esticava a idade mostrada ate ~90s). 150s = dois
// envios perdidos seguidos, o que ja e falha de verdade.
const LIMITE_COLETOR_S = 150;

export function HealthPill({ enabled }: { enabled: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, [enabled]);

  const { data } = useQuery({
    queryKey: ["header-relay-health"],
    enabled,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vps_metrics")
        .select("captured_at")
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (!enabled || !data?.captured_at) return null;

  const idade = Math.max(0, Math.floor((now - new Date(data.captured_at).getTime()) / 1000));
  if (idade <= LIMITE_COLETOR_S) {
    return <StatusDot tone="online">Servidor operacional</StatusDot>;
  }
  return <StatusDot tone="warning">{`Coletor parado há ${idade}s`}</StatusDot>;
}