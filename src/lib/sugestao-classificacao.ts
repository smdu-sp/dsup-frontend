// Sugestão de classificação a partir do texto do chamado (descrição + o que o
// técnico registrou). Roda no navegador, sobre a árvore do catálogo: as
// palavras-chave cadastradas no catálogo são a principal fonte, então
// melhorar o catálogo melhora as sugestões.

export interface ArvoreSugestao {
  id: string;
  nome: string;
  icone: string | null;
  subcategorias: {
    id: string;
    nome: string;
    descricao?: string | null;
    solicitacoes: { id: string; nome: string; palavras_chave: string | null; frente_padrao?: string }[];
  }[];
}

/** Classificação completa possível: um serviço, ou o nível mais fundo que existir. */
export interface FolhaCatalogo {
  chave: string;
  categoria: { id: string; nome: string; icone: string | null };
  subcategoria: { id: string; nome: string } | null;
  solicitacao: { id: string; nome: string } | null;
  /** "Subcategoria › Serviço" (sem a categoria). */
  rotulo: string;
  termos: { termo: string; peso: number }[];
}

export interface Sugestao {
  folha: FolhaCatalogo;
  pontos: number;
  forca: 'forte' | 'media';
  motivos: string[];
}

export const normaliza = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const GENERICAS = new Set([
  'para', 'com', 'sem', 'nao', 'sala', 'andar', 'pedido', 'solicitacao', 'temporario', 'temporaria', 'defeito',
  'avaria', 'avariado', 'conserto', 'instalacao', 'entre', 'outro', 'outros', 'geral', 'servico', 'servicos',
]);

const palavras = (t: string) => normaliza(t).split(' ').filter((p) => p.length >= 4 && !GENERICAS.has(p));

export function folhasDoCatalogo(arvore: ArvoreSugestao[]): FolhaCatalogo[] {
  const folhas: FolhaCatalogo[] = [];
  for (const c of arvore) {
    const categoria = { id: c.id, nome: c.nome, icone: c.icone };
    const termosCategoria = palavras(c.nome).map((termo) => ({ termo, peso: 1 }));
    if (!c.subcategorias.length) {
      folhas.push({ chave: c.id, categoria, subcategoria: null, solicitacao: null, rotulo: c.nome, termos: termosCategoria });
      continue;
    }
    for (const s of c.subcategorias) {
      const subcategoria = { id: s.id, nome: s.nome };
      const termosSub = palavras(s.nome).map((termo) => ({ termo, peso: 1 }));
      if (!s.solicitacoes.length) {
        folhas.push({ chave: s.id, categoria, subcategoria, solicitacao: null, rotulo: s.nome, termos: [...termosCategoria, ...termosSub] });
        continue;
      }
      for (const so of s.solicitacoes) {
        const chaves = (so.palavras_chave ?? '').split(',').map(normaliza).filter((p) => p.length >= 3);
        folhas.push({
          chave: so.id,
          categoria,
          subcategoria,
          solicitacao: { id: so.id, nome: so.nome },
          rotulo: `${s.nome} › ${so.nome}`,
          termos: [
            ...chaves.map((termo) => ({ termo, peso: 3 })),
            ...palavras(so.nome).map((termo) => ({ termo, peso: 2 })),
            ...termosSub,
          ],
        });
      }
    }
  }
  return folhas;
}

/** Palavra do catálogo casa com palavra do texto, tolerando plural e variações ("tomada"/"tomadas"). */
function casaPalavra(termo: string, tokens: Set<string>, texto: string): boolean {
  if (termo.includes(' ')) return ` ${texto} `.includes(` ${termo} `) || ` ${texto} `.includes(` ${termo}s `);
  if (tokens.has(termo)) return true;
  if (termo.length < 5) return tokens.has(`${termo}s`);
  const raiz = termo.slice(0, Math.max(5, termo.length - 2));
  for (const t of tokens) if (t.startsWith(raiz)) return true;
  return false;
}

export function sugerir(
  texto: string,
  folhas: FolhaCatalogo[],
  { categoriaAtual, maximo = 3 }: { categoriaAtual?: string | null; maximo?: number } = {},
): Sugestao[] {
  const normalizado = normaliza(texto);
  if (!normalizado) return [];
  const tokens = new Set(normalizado.split(' '));
  const resultado: Sugestao[] = [];
  for (const folha of folhas) {
    // Já mapeado para uma categoria (ex.: tipo legado Elétrica): só sugere dentro dela.
    if (categoriaAtual && folha.categoria.id !== categoriaAtual) continue;
    // Cada palavra conta uma vez, com o maior peso em que aparece (a mesma
    // palavra no nome da subcategoria e do serviço não vale em dobro).
    const casadas = new Map<string, number>();
    for (const { termo, peso } of folha.termos) {
      if (peso > (casadas.get(termo) ?? 0) && casaPalavra(termo, tokens, normalizado)) casadas.set(termo, peso);
    }
    const pontos = [...casadas.values()].reduce((a, b) => a + b, 0);
    if (pontos >= 3) {
      resultado.push({ folha, pontos, forca: pontos >= 5 ? 'forte' : 'media', motivos: [...casadas.keys()].slice(0, 4) });
    }
  }
  return resultado.sort((a, b) => b.pontos - a.pontos || a.folha.rotulo.localeCompare(b.folha.rotulo)).slice(0, maximo);
}
