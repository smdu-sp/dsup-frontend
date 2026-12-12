'use server';

import type { FrenteAtendimento } from '@prisma/client';
import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { requerPermissao, AcaoNaoAutorizada } from '@/shared/lib/permissao';
import { auditar } from '@/shared/lib/historico';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export type NivelCatalogo = 'categoria' | 'subcategoria' | 'solicitacao';

export interface ISolicitacaoCatalogo {
	id: string;
	subcategoria_id: string;
	nome: string;
	descricao: string | null;
	palavras_chave: string | null;
	frente_padrao: FrenteAtendimento;
	ordem: number;
	status: boolean;
	totalChamados: number;
}

export interface ISubcategoriaCatalogo {
	id: string;
	categoria_id: string;
	nome: string;
	descricao: string | null;
	icone: string | null;
	ordem: number;
	status: boolean;
	totalChamados: number;
	solicitacoes: ISolicitacaoCatalogo[];
}

export interface ICategoriaCatalogo {
	id: string;
	nome: string;
	descricao: string | null;
	icone: string | null;
	ordem: number;
	status: boolean;
	totalChamados: number;
	subcategorias: ISubcategoriaCatalogo[];
}

export interface DadosCategoria {
	id?: string;
	nome: string;
	descricao?: string | null;
	icone?: string | null;
}
export interface DadosSubcategoria extends DadosCategoria {
	categoria_id: string;
}
export interface DadosSolicitacao {
	id?: string;
	subcategoria_id: string;
	nome: string;
	descricao?: string | null;
	palavras_chave?: string | null;
	frente_padrao: FrenteAtendimento;
}

// ---------------------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------------------

const FRENTES_VALIDAS: FrenteAtendimento[] = ['PROPRIA', 'TERCEIRIZADA', 'CONDOMINIAL'];
const ORDEM = [{ ordem: 'asc' as const }, { nome: 'asc' as const }];

function texto(valor: string | null | undefined, max = 191): string | null {
	const limpo = (valor ?? '').trim().replace(/\s+/g, ' ');
	if (!limpo) return null;
	if (limpo.length > max) throw new ErroDeNegocio(`Texto muito longo (máximo de ${max} caracteres).`);
	return limpo;
}

function nomeObrigatorio(nome: string): string {
	const limpo = texto(nome);
	if (!limpo) throw new ErroDeNegocio('Informe o nome.');
	return limpo;
}

/** Normaliza palavras-chave: separadas por vírgula, sem repetição, em minúsculas. */
function palavrasChave(valor?: string | null): string | null {
	const termos = (valor ?? '')
		.split(/[,;\n]/)
		.map((t) => t.trim().toLowerCase())
		.filter(Boolean);
	return termos.length ? [...new Set(termos)].join(', ') : null;
}

async function exigeAdmin() {
	const usuario = await getUsuarioAtual();
	requerPermissao(usuario, ['ADM']);
	return usuario;
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

/**
 * Árvore completa do catálogo. `incluirInativos` só vale para ADM/DEV — os
 * demais usuários sempre recebem apenas os itens ativos (com pais ativos).
 */
export async function listarArvore(incluirInativos = false): Promise<ICategoriaCatalogo[]> {
	const usuario = await getUsuarioAtual();
	if (!usuario) return [];
	const admin = ['ADM', 'DEV'].includes(usuario.permissao);
	const soAtivos = !(incluirInativos && admin);
	const filtro = soAtivos ? { status: true } : {};

	const [categorias, porCategoria, porSubcategoria, porSolicitacao] = await Promise.all([
		prisma.categoria.findMany({
			where: filtro,
			orderBy: ORDEM,
			select: {
				id: true, nome: true, descricao: true, icone: true, ordem: true, status: true,
				subcategorias: {
					where: filtro,
					orderBy: ORDEM,
					select: {
						id: true, categoria_id: true, nome: true, descricao: true, icone: true, ordem: true, status: true,
						solicitacoes: {
							where: filtro,
							orderBy: ORDEM,
							select: {
								id: true, subcategoria_id: true, nome: true, descricao: true, palavras_chave: true,
								frente_padrao: true, ordem: true, status: true,
							},
						},
					},
				},
			},
		}),
		prisma.ordem.groupBy({ by: ['categoria_id'], _count: { _all: true }, where: { categoria_id: { not: null } } }),
		prisma.ordem.groupBy({ by: ['subcategoria_id'], _count: { _all: true }, where: { subcategoria_id: { not: null } } }),
		prisma.ordem.groupBy({ by: ['solicitacao_id'], _count: { _all: true }, where: { solicitacao_id: { not: null } } }),
	]);

	const contagem = (grupos: { _count: { _all: number } }[], chave: string) =>
		new Map(grupos.map((g) => [(g as unknown as Record<string, string>)[chave], g._count._all]));
	const cCat = contagem(porCategoria, 'categoria_id');
	const cSub = contagem(porSubcategoria, 'subcategoria_id');
	const cSol = contagem(porSolicitacao, 'solicitacao_id');

	return categorias.map((cat) => ({
		...cat,
		totalChamados: cCat.get(cat.id) ?? 0,
		subcategorias: cat.subcategorias.map((sub) => ({
			...sub,
			totalChamados: cSub.get(sub.id) ?? 0,
			solicitacoes: sub.solicitacoes.map((sol) => ({ ...sol, totalChamados: cSol.get(sol.id) ?? 0 })),
		})),
	}));
}

// ---------------------------------------------------------------------------
// Escrita (ADM)
// ---------------------------------------------------------------------------

export async function salvarCategoria(dados: DadosCategoria): Promise<Resultado<{ id: string }>> {
	try {
		const usuario = await exigeAdmin();
		const valores = { nome: nomeObrigatorio(dados.nome), descricao: texto(dados.descricao, 1000), icone: texto(dados.icone) };
		if (dados.id) {
			const antes = await prisma.categoria.findUnique({ where: { id: dados.id } });
			if (!antes) throw new ErroDeNegocio('Categoria não encontrada.');
			await prisma.categoria.update({ where: { id: dados.id }, data: valores });
			await auditar({ entidade: 'categoria', entidade_id: dados.id, acao: 'editar', valor_anterior: { nome: antes.nome, descricao: antes.descricao, icone: antes.icone }, valor_novo: valores, usuario_id: usuario.id });
			return sucesso({ id: dados.id });
		}
		const ultima = await prisma.categoria.aggregate({ _max: { ordem: true } });
		const criada = await prisma.categoria.create({ data: { ...valores, ordem: (ultima._max.ordem ?? 0) + 1 } });
		await auditar({ entidade: 'categoria', entidade_id: criada.id, acao: 'criar', valor_novo: valores, usuario_id: usuario.id });
		return sucesso({ id: criada.id });
	} catch (erro) {
		return falha(erro, 'Já existe uma categoria com esse nome.');
	}
}

export async function salvarSubcategoria(dados: DadosSubcategoria): Promise<Resultado<{ id: string }>> {
	try {
		const usuario = await exigeAdmin();
		const categoria = await prisma.categoria.findUnique({ where: { id: dados.categoria_id } });
		if (!categoria) throw new ErroDeNegocio('Categoria não encontrada.');
		const valores = { nome: nomeObrigatorio(dados.nome), descricao: texto(dados.descricao, 1000), icone: texto(dados.icone) };
		if (dados.id) {
			const antes = await prisma.subcategoria.findUnique({ where: { id: dados.id } });
			if (!antes) throw new ErroDeNegocio('Subcategoria não encontrada.');
			// Mover de categoria mudaria a classificação dos chamados já abertos.
			if (antes.categoria_id !== dados.categoria_id) throw new ErroDeNegocio('Não é possível mover uma subcategoria para outra categoria.');
			await prisma.subcategoria.update({ where: { id: dados.id }, data: valores });
			await auditar({ entidade: 'subcategoria', entidade_id: dados.id, acao: 'editar', valor_anterior: { nome: antes.nome, descricao: antes.descricao, icone: antes.icone }, valor_novo: valores, usuario_id: usuario.id });
			return sucesso({ id: dados.id });
		}
		const ultima = await prisma.subcategoria.aggregate({ _max: { ordem: true }, where: { categoria_id: dados.categoria_id } });
		const criada = await prisma.subcategoria.create({ data: { ...valores, categoria_id: dados.categoria_id, ordem: (ultima._max.ordem ?? 0) + 1 } });
		await auditar({ entidade: 'subcategoria', entidade_id: criada.id, acao: 'criar', valor_novo: { ...valores, categoria_id: dados.categoria_id }, usuario_id: usuario.id });
		return sucesso({ id: criada.id });
	} catch (erro) {
		return falha(erro, 'Já existe uma subcategoria com esse nome nesta categoria.');
	}
}

export async function salvarSolicitacao(dados: DadosSolicitacao): Promise<Resultado<{ id: string }>> {
	try {
		const usuario = await exigeAdmin();
		const subcategoria = await prisma.subcategoria.findUnique({ where: { id: dados.subcategoria_id } });
		if (!subcategoria) throw new ErroDeNegocio('Subcategoria não encontrada.');
		if (!FRENTES_VALIDAS.includes(dados.frente_padrao)) throw new ErroDeNegocio('Frente de atendimento inválida.');
		const valores = {
			nome: nomeObrigatorio(dados.nome),
			descricao: texto(dados.descricao, 1000),
			palavras_chave: palavrasChave(dados.palavras_chave),
			frente_padrao: dados.frente_padrao,
		};
		if (dados.id) {
			const antes = await prisma.solicitacao.findUnique({ where: { id: dados.id } });
			if (!antes) throw new ErroDeNegocio('Solicitação não encontrada.');
			if (antes.subcategoria_id !== dados.subcategoria_id) throw new ErroDeNegocio('Não é possível mover uma solicitação para outra subcategoria.');
			await prisma.solicitacao.update({ where: { id: dados.id }, data: valores });
			await auditar({ entidade: 'solicitacao', entidade_id: dados.id, acao: 'editar', valor_anterior: { nome: antes.nome, descricao: antes.descricao, palavras_chave: antes.palavras_chave, frente_padrao: antes.frente_padrao }, valor_novo: valores, usuario_id: usuario.id });
			return sucesso({ id: dados.id });
		}
		const ultima = await prisma.solicitacao.aggregate({ _max: { ordem: true }, where: { subcategoria_id: dados.subcategoria_id } });
		const criada = await prisma.solicitacao.create({ data: { ...valores, subcategoria_id: dados.subcategoria_id, ordem: (ultima._max.ordem ?? 0) + 1 } });
		await auditar({ entidade: 'solicitacao', entidade_id: criada.id, acao: 'criar', valor_novo: { ...valores, subcategoria_id: dados.subcategoria_id }, usuario_id: usuario.id });
		return sucesso({ id: criada.id });
	} catch (erro) {
		return falha(erro, 'Já existe uma solicitação com esse nome nesta subcategoria.');
	}
}

/** Ativa/desativa. Nunca apaga: chamados antigos continuam apontando para o item. */
export async function alterarStatus(nivel: NivelCatalogo, id: string, status: boolean): Promise<Resultado> {
	try {
		const usuario = await exigeAdmin();
		if (nivel === 'categoria') await prisma.categoria.update({ where: { id }, data: { status } });
		else if (nivel === 'subcategoria') await prisma.subcategoria.update({ where: { id }, data: { status } });
		else if (nivel === 'solicitacao') await prisma.solicitacao.update({ where: { id }, data: { status } });
		else throw new AcaoNaoAutorizada('Nível inválido.');
		await auditar({ entidade: nivel, entidade_id: id, acao: status ? 'ativar' : 'desativar', campo: 'status', valor_anterior: String(!status), valor_novo: String(status), usuario_id: usuario.id });
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro);
	}
}

/** Grava a ordem de exibição: `ids` na ordem desejada (todos do mesmo pai). */
export async function reordenar(nivel: NivelCatalogo, ids: string[]): Promise<Resultado> {
	try {
		await exigeAdmin();
		if (new Set(ids).size !== ids.length) throw new ErroDeNegocio('Lista de itens inválida.');
		await prisma.$transaction(
			ids.map((id, i) => {
				const data = { ordem: i + 1 };
				if (nivel === 'categoria') return prisma.categoria.update({ where: { id }, data });
				if (nivel === 'subcategoria') return prisma.subcategoria.update({ where: { id }, data });
				return prisma.solicitacao.update({ where: { id }, data });
			}),
		);
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro);
	}
}
