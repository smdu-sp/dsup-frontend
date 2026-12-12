import type { FrenteAtendimento, Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ErroDeNegocio } from './resultado';

export interface Classificacao {
  categoria_id: string | null;
  subcategoria_id: string | null;
  solicitacao_id: string | null;
  frente: FrenteAtendimento | null;
}

/**
 * Pendente = ainda não chegou ao nível mais fundo que o catálogo oferece
 * (serviço; ou subcategoria/categoria quando não há nada abaixo) e não foi
 * marcado como fora do catálogo.
 */
const INCOMPLETO: Prisma.OrdemWhereInput = {
  OR: [
    { categoria_id: null },
    { subcategoria_id: null, categoria: { subcategorias: { some: { status: true } } } },
    { solicitacao_id: null, subcategoria: { solicitacoes: { some: { status: true } } } },
  ],
};
export const PENDENTE: Prisma.OrdemWhereInput = { AND: [{ fora_catalogo: false }, INCOMPLETO] };
export const CLASSIFICADO: Prisma.OrdemWhereInput = { AND: [{ fora_catalogo: false }, { NOT: INCOMPLETO }] };

export interface PedidoClassificacao {
  categoria_id?: string | null;
  subcategoria_id?: string | null;
  solicitacao_id?: string | null;
}

/**
 * Resolve a classificação de baixo para cima: a solicitação define a
 * subcategoria, que define a categoria. O que vier nos níveis de cima é
 * conferido, nunca confiado.
 *
 * `completa`: exige o nível mais fundo disponível (serviço, ou a
 * subcategoria/categoria quando não há nada abaixo dela) — é o que a
 * reclassificação precisa para tirar o chamado da fila.
 */
export async function resolveClassificacao(pedido: PedidoClassificacao, { completa = false } = {}): Promise<Classificacao> {
  if (pedido.solicitacao_id) {
    const solicitacao = await prisma.solicitacao.findUnique({
      where: { id: pedido.solicitacao_id }, include: { subcategoria: { include: { categoria: true } } },
    });
    if (!solicitacao || !solicitacao.status || !solicitacao.subcategoria.status || !solicitacao.subcategoria.categoria.status) {
      throw new ErroDeNegocio('O serviço escolhido não está mais disponível. Volte e escolha outro.');
    }
    if ((pedido.subcategoria_id && pedido.subcategoria_id !== solicitacao.subcategoria_id)
      || (pedido.categoria_id && pedido.categoria_id !== solicitacao.subcategoria.categoria_id)) {
      throw new ErroDeNegocio('Classificação do chamado inconsistente.');
    }
    return {
      categoria_id: solicitacao.subcategoria.categoria_id,
      subcategoria_id: solicitacao.subcategoria_id,
      solicitacao_id: solicitacao.id,
      frente: solicitacao.frente_padrao,
    };
  }
  if (pedido.subcategoria_id) {
    const subcategoria = await prisma.subcategoria.findUnique({
      where: { id: pedido.subcategoria_id },
      include: { categoria: true, _count: { select: { solicitacoes: { where: { status: true } } } } },
    });
    if (!subcategoria || !subcategoria.status || !subcategoria.categoria.status) {
      throw new ErroDeNegocio('A subcategoria escolhida não está mais disponível.');
    }
    if (pedido.categoria_id && pedido.categoria_id !== subcategoria.categoria_id) {
      throw new ErroDeNegocio('Classificação do chamado inconsistente.');
    }
    if (completa && subcategoria._count.solicitacoes > 0) throw new ErroDeNegocio('Escolha o serviço.');
    return { categoria_id: subcategoria.categoria_id, subcategoria_id: subcategoria.id, solicitacao_id: null, frente: null };
  }
  if (pedido.categoria_id) {
    const categoria = await prisma.categoria.findUnique({
      where: { id: pedido.categoria_id },
      include: { _count: { select: { subcategorias: { where: { status: true } } } } },
    });
    if (!categoria || !categoria.status) throw new ErroDeNegocio('A categoria escolhida não está mais disponível.');
    if (completa && categoria._count.subcategorias > 0) throw new ErroDeNegocio('Escolha a subcategoria e o serviço.');
    return { categoria_id: categoria.id, subcategoria_id: null, solicitacao_id: null, frente: null };
  }
  if (completa) throw new ErroDeNegocio('Escolha a classificação.');
  return { categoria_id: null, subcategoria_id: null, solicitacao_id: null, frente: null };
}
