'use server';

import type { FrenteAtendimento, Prisma } from '@prisma/client';
import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { requerPermissao } from '@/shared/lib/permissao';
import { auditar } from '@/shared/lib/historico';
import { CLASSIFICADO, PENDENTE, resolveClassificacao, type PedidoClassificacao } from '@/shared/lib/classificacao';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';

// Fila para completar a classificação dos chamados pelo catálogo novo:
// chamados antigos (só com o "tipo" legado, ou com a categoria mapeada dele)
// e os abertos com "Não encontrei". O tipo legado nunca é alterado — continua
// valendo para os relatórios históricos.

export type ModoFila = 'pendentes' | 'classificados' | 'fora' | 'todos';

export interface FiltroFila {
	modo?: ModoFila;
	/** '' = todos; 'nenhum' = sem tipo legado (abertos pelo catálogo). */
	tipo_id?: string;
	/** '' = todas; 'nenhuma' = sem categoria. */
	categoria_id?: string;
	ano?: number;
	busca?: string;
	pagina?: number;
	limite?: number;
}

export interface IItemFila {
	id: string;
	data_solicitacao: Date;
	status: number;
	observacoes: string;
	andar: number;
	sala: string;
	unidade: string | null;
	tipo: { nome: string; cor: string } | null;
	categoria: { id: string; nome: string } | null;
	subcategoria: { id: string; nome: string } | null;
	solicitacao: { id: string; nome: string } | null;
	fora_catalogo: boolean;
	pendente: boolean;
	/** O que o técnico registrou: descrições dos serviços e materiais usados. */
	registrosTecnicos: string[];
}

export interface IResumoFila {
	total: number;
	pendentes: number;
	classificados: number;
	fora: number;
	porTipo: { tipo_id: string | null; nome: string; total: number; pendentes: number }[];
}

/** Estado de classificação de um chamado, para desfazer uma alteração. */
export interface IEstadoClassificacao {
	id: string;
	categoria_id: string | null;
	subcategoria_id: string | null;
	solicitacao_id: string | null;
	frente: FrenteAtendimento | null;
	fora_catalogo: boolean;
}

const LIMITE_LOTE = 200;
const FRENTES_VALIDAS = new Set(['PROPRIA', 'TERCEIRIZADA', 'CONDOMINIAL']);


async function exigeEquipe() {
	const usuario = await getUsuarioAtual();
	requerPermissao(usuario, ['ADM', 'TEC']);
	return usuario;
}

function filtro({ modo = 'pendentes', tipo_id = '', categoria_id = '', ano, busca = '' }: FiltroFila): Prisma.OrdemWhereInput {
	const partes: Prisma.OrdemWhereInput[] = [];
	if (modo === 'pendentes') partes.push(PENDENTE);
	if (modo === 'classificados') partes.push(CLASSIFICADO);
	if (modo === 'fora') partes.push({ fora_catalogo: true });
	if (tipo_id) partes.push({ tipo_id: tipo_id === 'nenhum' ? null : tipo_id });
	if (categoria_id) partes.push({ categoria_id: categoria_id === 'nenhuma' ? null : categoria_id });
	if (ano && Number.isInteger(ano)) {
		partes.push({ data_solicitacao: { gte: new Date(ano, 0, 1), lt: new Date(ano + 1, 0, 1) } });
	}
	const termo = busca.trim().slice(0, 100);
	if (termo) {
		partes.push({
			OR: [
				{ id: { contains: termo } },
				{ observacoes: { contains: termo } },
				{ sala: { contains: termo } },
				{ servicos: { some: { descricao: { contains: termo } } } },
			],
		});
	}
	return { AND: partes };
}

export async function listarFila(filtros: FiltroFila = {}): Promise<Resultado<{ itens: IItemFila[]; total: number; pagina: number; limite: number }>> {
	try {
		await exigeEquipe();
		const limite = Math.min(Math.max(Math.trunc(filtros.limite ?? 25), 5), 100);
		const where = filtro(filtros);
		const total = await prisma.ordem.count({ where });
		const paginas = Math.max(1, Math.ceil(total / limite));
		const pagina = Math.min(Math.max(Math.trunc(filtros.pagina ?? 1), 1), paginas);
		const ordens = await prisma.ordem.findMany({
				where,
				orderBy: [{ data_solicitacao: 'desc' }, { id: 'desc' }],
				skip: (pagina - 1) * limite,
				take: limite,
				select: {
					id: true, data_solicitacao: true, status: true, observacoes: true, andar: true, sala: true, fora_catalogo: true,
					unidade: { select: { sigla: true } },
					tipoChamado: { select: { nome: true, cor: true } },
					categoria: { select: { id: true, nome: true } },
					subcategoria: { select: { id: true, nome: true } },
					solicitacao: { select: { id: true, nome: true } },
					servicos: {
						orderBy: { data_inicio: 'asc' },
						select: { descricao: true, materiais: { select: { nome: true } } },
					},
				},
			});
		// Quais da página ainda estão pendentes (para o modo "todos").
		const pendentes = await prisma.ordem.findMany({ where: { AND: [{ id: { in: ordens.map((o) => o.id) } }, PENDENTE] }, select: { id: true } });
		const idsPendentes = new Set(pendentes.map((p) => p.id));
		return sucesso({
			total, pagina, limite,
			itens: ordens.map((o) => ({
				id: o.id,
				data_solicitacao: o.data_solicitacao,
				status: o.status,
				observacoes: o.observacoes,
				andar: o.andar,
				sala: o.sala,
				unidade: o.unidade?.sigla ?? null,
				tipo: o.tipoChamado,
				categoria: o.categoria,
				subcategoria: o.subcategoria,
				solicitacao: o.solicitacao,
				fora_catalogo: o.fora_catalogo,
				pendente: idsPendentes.has(o.id),
				registrosTecnicos: [
					...o.servicos.map((s) => s.descricao?.trim()).filter((d): d is string => !!d),
					...(o.servicos.some((s) => s.materiais.length)
						? [`Materiais: ${[...new Set(o.servicos.flatMap((s) => s.materiais.map((m) => m.nome.trim())))].join(', ')}`]
						: []),
				],
			})),
		});
	} catch (erro) {
		return falha(erro);
	}
}

export async function resumoFila(): Promise<Resultado<IResumoFila>> {
	try {
		await exigeEquipe();
		const [total, pendentes, fora, tipos, porTipo, pendentesPorTipo] = await Promise.all([
			prisma.ordem.count(),
			prisma.ordem.count({ where: PENDENTE }),
			prisma.ordem.count({ where: { fora_catalogo: true } }),
			prisma.tipoChamado.findMany({ select: { id: true, nome: true } }),
			prisma.ordem.groupBy({ by: ['tipo_id'], _count: { _all: true } }),
			prisma.ordem.groupBy({ by: ['tipo_id'], where: PENDENTE, _count: { _all: true } }),
		]);
		const nomes = new Map(tipos.map((t) => [t.id, t.nome]));
		const pend = new Map(pendentesPorTipo.map((g) => [g.tipo_id, g._count._all]));
		return sucesso({
			total, pendentes, fora,
			classificados: total - pendentes - fora,
			porTipo: porTipo
				.map((g) => ({
					tipo_id: g.tipo_id,
					nome: g.tipo_id ? nomes.get(g.tipo_id) ?? '?' : 'Abertos pelo catálogo',
					total: g._count._all,
					pendentes: pend.get(g.tipo_id) ?? 0,
				}))
				.sort((a, b) => b.pendentes - a.pendentes || b.total - a.total),
		});
	} catch (erro) {
		return falha(erro);
	}
}

function validaIds(ids: string[]) {
	const unicos = [...new Set((ids ?? []).filter((i) => typeof i === 'string' && i))];
	if (!unicos.length) throw new ErroDeNegocio('Selecione ao menos um chamado.');
	if (unicos.length > LIMITE_LOTE) throw new ErroDeNegocio(`Reclassifique no máximo ${LIMITE_LOTE} chamados por vez.`);
	return unicos;
}

const selecionaEstado = {
	id: true, categoria_id: true, subcategoria_id: true, solicitacao_id: true, frente: true, fora_catalogo: true,
} as const;

/** Aplica a mesma classificação (completa) a um ou vários chamados. Devolve o estado anterior, para desfazer. */
export async function reclassificar(ids: string[], alvo: PedidoClassificacao): Promise<Resultado<IEstadoClassificacao[]>> {
	try {
		const usuario = await exigeEquipe();
		const lista = validaIds(ids);
		const nova = await resolveClassificacao(alvo, { completa: true });
		const anteriores = await prisma.ordem.findMany({ where: { id: { in: lista } }, select: selecionaEstado });
		if (anteriores.length !== lista.length) throw new ErroDeNegocio('Algum chamado selecionado não existe mais. Atualize a lista.');

		await prisma.$transaction(async (tx) => {
			for (const antes of anteriores) {
				// Sem serviço no alvo (categoria/subcategoria sem nada abaixo), a frente atual é mantida.
				const depois = { ...nova, frente: nova.frente ?? antes.frente, fora_catalogo: false };
				await tx.ordem.update({ where: { id: antes.id }, data: depois });
				await auditar({
					entidade: 'ordem', entidade_id: antes.id, acao: 'reclassificar', campo: 'classificacao',
					valor_anterior: semId(antes), valor_novo: depois, usuario_id: usuario.id,
				}, tx);
			}
		});
		return sucesso(anteriores);
	} catch (erro) {
		return falha(erro);
	}
}

/** Marca (ou desmarca) como "fora do catálogo": revisado, sem serviço correspondente. */
export async function marcarForaCatalogo(ids: string[], fora = true): Promise<Resultado<IEstadoClassificacao[]>> {
	try {
		const usuario = await exigeEquipe();
		const lista = validaIds(ids);
		const anteriores = await prisma.ordem.findMany({ where: { id: { in: lista } }, select: selecionaEstado });
		await prisma.$transaction(async (tx) => {
			for (const antes of anteriores) {
				if (antes.fora_catalogo === fora) continue;
				await tx.ordem.update({ where: { id: antes.id }, data: { fora_catalogo: fora } });
				await auditar({
					entidade: 'ordem', entidade_id: antes.id, acao: fora ? 'fora_catalogo' : 'voltar_fila', campo: 'fora_catalogo',
					valor_anterior: antes.fora_catalogo, valor_novo: fora, usuario_id: usuario.id,
				}, tx);
			}
		});
		return sucesso(anteriores);
	} catch (erro) {
		return falha(erro);
	}
}

/** Volta os chamados ao estado devolvido por reclassificar/marcarForaCatalogo. */
export async function desfazer(estados: IEstadoClassificacao[]): Promise<Resultado<number>> {
	try {
		const usuario = await exigeEquipe();
		validaIds((estados ?? []).map((e) => e.id));
		// Confere cada estado como uma classificação válida (não confia no navegador).
		const conferidos: IEstadoClassificacao[] = [];
		for (const e of estados) {
			const c = await resolveClassificacao(e);
			if (e.frente !== null && !FRENTES_VALIDAS.has(e.frente)) throw new ErroDeNegocio('Frente inválida.');
			conferidos.push({ ...c, id: e.id, frente: e.frente, fora_catalogo: e.fora_catalogo === true });
		}
		await prisma.$transaction(async (tx) => {
			for (const e of conferidos) {
				const antes = await tx.ordem.findUnique({ where: { id: e.id }, select: selecionaEstado });
				if (!antes) continue;
				await tx.ordem.update({ where: { id: e.id }, data: semId(e) });
				await auditar({
					entidade: 'ordem', entidade_id: e.id, acao: 'desfazer_reclassificacao', campo: 'classificacao',
					valor_anterior: semId(antes), valor_novo: semId(e), usuario_id: usuario.id,
				}, tx);
			}
		});
		return sucesso(conferidos.length);
	} catch (erro) {
		return falha(erro);
	}
}

function semId<T extends { id: string }>(estado: T): Omit<T, 'id'> {
	const { id: _id, ...resto } = estado;
	void _id;
	return resto;
}
