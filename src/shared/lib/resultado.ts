import { Prisma } from '@prisma/client';
import { AcaoNaoAutorizada } from './permissao';

/** Retorno padrão das Server Actions novas: nunca lançam, o erro vem como texto para o usuário. */
export type Resultado<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export const sucesso = <T,>(data: T): Resultado<T> => ({ ok: true, data });

/** Erro de regra de negócio, com mensagem pronta para exibir. */
export class ErroDeNegocio extends Error {}

/**
 * Converte qualquer erro em Resultado. Mensagens de regra de negócio e de
 * permissão passam; erros inesperados viram uma mensagem genérica (o detalhe
 * vai para o log do servidor, não para a tela).
 */
export function falha(erro: unknown, duplicado = 'Já existe um registro com esse nome.'): Resultado<never> {
	if (erro instanceof ErroDeNegocio || erro instanceof AcaoNaoAutorizada) return { ok: false, error: erro.message };
	if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') return { ok: false, error: duplicado };
	console.error(erro);
	return { ok: false, error: 'Não foi possível concluir a operação. Tente novamente.' };
}
