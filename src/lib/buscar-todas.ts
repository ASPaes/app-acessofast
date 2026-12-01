// Busca TODAS as linhas de uma consulta, em páginas, sem teto fixo.
//
// Por que existe: a API do Supabase devolve no máximo 1000 linhas por
// resposta e corta o resto sem erro nenhum. Em 01/12/2026 isso escondia 189
// dos 1.189 clientes da Delvale (de "S" a "Z") e, com um .limit(500) que
// havia na tela de Dispositivos, 20 computadores do super_admin. Toda tela que
// carrega a lista inteira para filtrar no navegador tem de passar por aqui.
//
// Uso — a consulta é montada de novo a cada página, porque o builder do
// supabase-js não deve ser reaproveitado depois de executado:
//
//   const linhas = await buscarTodas((de, ate) =>
//     supabase.from("clients").select("id, name")
//       .eq("tenant_id", tenant)
//       .order("name").order("id")   // desempate ÚNICO: sem ele a paginação
//       .range(de, ate),              // pode repetir ou pular linha
//   );
//
// A ordem precisa terminar numa coluna única (normalmente `id`): com linhas
// empatadas na ordenação, o banco não garante a mesma ordem entre uma página
// e outra.

// Teto padrão de linhas por resposta da API (Settings → API → Max rows). Se
// alguém baixar esse teto no painel do Supabase, baixar aqui junto: uma página
// que volta com menos linhas que PAGINA_API encerra a busca.
export const PAGINA_API = 1000;

type RespostaPagina<T> = { data: T[] | null; error: unknown };

export async function buscarTodas<T>(
  pagina: (de: number, ate: number) => PromiseLike<RespostaPagina<T>>,
): Promise<T[]> {
  const linhas: T[] = [];
  for (let de = 0; ; de += PAGINA_API) {
    const { data, error } = await pagina(de, de + PAGINA_API - 1);
    if (error) throw error;
    const lote = data ?? [];
    linhas.push(...lote);
    if (lote.length < PAGINA_API) return linhas;
  }
}
