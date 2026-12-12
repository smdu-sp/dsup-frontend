import type { Prisma, Usuario } from '@prisma/client';
import { prisma } from './prisma';
import { AcaoNaoAutorizada } from './permissao';

/** Equipe = quem atende (TEC, ADM, DEV). O solicitante comum é USR. */
export const ehEquipe = (usuario: Pick<Usuario, 'permissao'>) => usuario.permissao !== 'USR';

/**
 * Mesma regra de visibilidade de ordemServices.buscarPorId: a equipe vê
 * todos os chamados; o USR vê os que abriu e os da sua unidade.
 */
export function filtroVisibilidade(usuario: Usuario): Prisma.OrdemWhereInput {
  if (ehEquipe(usuario)) return {};
  // Atenção: `unidade_id: undefined` viraria "sem filtro" no Prisma — por
  // isso o usuário sem unidade só vê os próprios chamados.
  if (!usuario.unidade_id) return { solicitante_id: usuario.id };
  return { OR: [{ unidade_id: usuario.unidade_id }, { solicitante_id: usuario.id }] };
}

/** Busca o chamado só se o usuário puder vê-lo; senão lança como "não encontrado". */
export async function exigeOrdemVisivel(usuario: Usuario | null, ordem_id: string) {
  if (!usuario || usuario.status !== 1) throw new AcaoNaoAutorizada('Operação não autorizada para este usuário.');
  const ordem = await prisma.ordem.findFirst({
    where: { AND: [{ id: ordem_id }, filtroVisibilidade(usuario)] },
    include: {
      solicitante: { select: { id: true, nome: true, email: true } },
      servicos: {
        where: { status: { in: [1, 5] } },
        select: { tecnico: { select: { id: true, nome: true, email: true } } },
      },
    },
  });
  if (!ordem) throw new AcaoNaoAutorizada('Chamado não encontrado.');
  return { usuario, ordem };
}
