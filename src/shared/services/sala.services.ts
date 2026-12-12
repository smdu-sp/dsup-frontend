'use server';

import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { requerPermissao } from '@/shared/lib/permissao';
import { auditar } from '@/shared/lib/historico';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';

export interface ISala {
	id: string;
	andar: number;
	nome: string;
	status: boolean;
	totalChamados: number;
}

export interface IAndar {
	id: string;
	numero: number;
	status: boolean;
	totalSalas: number;
	salasAtivas: number;
}

export interface ISugestaoSala {
	andar: number;
	nome: string;
	totalChamados: number;
}

const ANDAR_MIN = -5;
const ANDAR_MAX = 60;

function validaAndar(andar: number): number {
	if (!Number.isInteger(andar) || andar < ANDAR_MIN || andar > ANDAR_MAX) {
		throw new ErroDeNegocio(`Andar inválido (use um número entre ${ANDAR_MIN} e ${ANDAR_MAX}).`);
	}
	return andar;
}

function validaNome(nome: string): string {
	const limpo = (nome ?? '').trim().replace(/\s+/g, ' ');
	if (!limpo) throw new ErroDeNegocio('Informe o nome da sala.');
	if (limpo.length > 191) throw new ErroDeNegocio('Nome da sala muito longo.');
	return limpo;
}

/**
 * Chave para comparar nomes de sala: ignora maiúsculas, acentos, espaços e
 * pontuação, para "191-A", "191 a" e "191A" (ou "Reunião"/"reuniao") serem a
 * mesma sala.
 */
const chave = (andar: number, nome: string) =>
	`${andar}|${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** O andar precisa estar cadastrado (e ativo) para receber salas. */
async function exigeAndarAtivo(numero: number) {
	validaAndar(numero);
	const andar = await prisma.andar.findUnique({ where: { numero } });
	if (!andar) throw new ErroDeNegocio(`O andar ${numero} não está cadastrado. Cadastre o andar primeiro.`);
	if (!andar.status) throw new ErroDeNegocio(`O andar ${numero} está desativado. Ative-o para usar.`);
	return andar;
}

async function exigeAdmin() {
	const usuario = await getUsuarioAtual();
	requerPermissao(usuario, ['ADM']);
	return usuario;
}

/** Todos os andares (ADM), com quantas salas cada um tem. */
export async function listarAndares(): Promise<IAndar[]> {
	try {
		await exigeAdmin();
		const andares = await prisma.andar.findMany({ orderBy: { numero: 'asc' }, include: { salas: { select: { status: true } } } });
		return andares.map((a) => ({
			id: a.id,
			numero: a.numero,
			status: a.status,
			totalSalas: a.salas.length,
			salasAtivas: a.salas.filter((s) => s.status).length,
		}));
	} catch {
		return [];
	}
}

export async function criarAndar(numero: number): Promise<Resultado<{ id: string; numero: number }>> {
	try {
		const usuario = await exigeAdmin();
		validaAndar(numero);
		if (await prisma.andar.findUnique({ where: { numero } })) throw new ErroDeNegocio(`O andar ${numero} já está cadastrado.`);
		const andar = await prisma.andar.create({ data: { numero } });
		await auditar({ entidade: 'andar', entidade_id: andar.id, acao: 'criar', valor_novo: { numero }, usuario_id: usuario.id });
		return sucesso({ id: andar.id, numero: andar.numero });
	} catch (erro) {
		return falha(erro, 'Esse andar já está cadastrado.');
	}
}

/**
 * Ativa/desativa um andar. Desativado, ele e as salas dele somem da abertura
 * de chamado; nada é apagado e os chamados continuam ligados às salas.
 */
export async function alterarStatusAndar(id: string, status: boolean): Promise<Resultado> {
	try {
		const usuario = await exigeAdmin();
		const antes = await prisma.andar.findUnique({ where: { id } });
		if (!antes) throw new ErroDeNegocio('Andar não encontrado.');
		await prisma.andar.update({ where: { id }, data: { status } });
		await auditar({ entidade: 'andar', entidade_id: id, acao: status ? 'ativar' : 'desativar', campo: 'status', valor_anterior: String(antes.status), valor_novo: String(status), usuario_id: usuario.id });
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro);
	}
}

/** Todas as salas (ADM), com quantos chamados apontam para cada uma. */
export async function listar(): Promise<ISala[]> {
	try {
		await exigeAdmin();
		const salas = await prisma.sala.findMany({
			orderBy: [{ andar: 'asc' }, { nome: 'asc' }],
			include: { _count: { select: { ordens: true } } },
		});
		return salas.map((s) => ({ id: s.id, andar: s.andar, nome: s.nome, status: s.status, totalChamados: s._count.ordens }));
	} catch {
		return [];
	}
}

/** Salas ativas de andares ativos, para a abertura de chamado (qualquer usuário logado). */
export async function listarAtivas(): Promise<{ id: string; andar: number; nome: string }[]> {
	const usuario = await getUsuarioAtual();
	if (!usuario) return [];
	return prisma.sala.findMany({
		where: { status: true, andarCadastrado: { status: true } },
		orderBy: [{ andar: 'asc' }, { nome: 'asc' }],
		select: { id: true, andar: true, nome: true },
	});
}

/**
 * Cadastra várias salas de um andar. Nomes repetidos (na lista ou já
 * cadastrados, sem diferenciar maiúsculas) são ignorados.
 */
export async function criarVarias(andar: number, nomes: string[]): Promise<Resultado<{ criadas: number; ignoradas: number }>> {
	try {
		const usuario = await exigeAdmin();
		await exigeAndarAtivo(andar);
		const limpos = nomes.map((n) => n.trim()).filter(Boolean).map(validaNome);
		if (limpos.length === 0) throw new ErroDeNegocio('Informe ao menos uma sala.');
		if (limpos.length > 200) throw new ErroDeNegocio('Cadastre no máximo 200 salas por vez.');

		const existentes = await prisma.sala.findMany({ where: { andar }, select: { nome: true } });
		const vistas = new Set(existentes.map((s) => chave(andar, s.nome)));
		const novas: string[] = [];
		for (const nome of limpos) {
			const k = chave(andar, nome);
			if (vistas.has(k)) continue;
			vistas.add(k);
			novas.push(nome);
		}
		if (novas.length) {
			await prisma.sala.createMany({ data: novas.map((nome) => ({ andar, nome })) });
			await auditar({ entidade: 'sala', entidade_id: `andar:${andar}`, acao: 'criar', valor_novo: novas, usuario_id: usuario.id });
		}
		return sucesso({ criadas: novas.length, ignoradas: limpos.length - novas.length });
	} catch (erro) {
		return falha(erro, 'Já existe uma sala com esse nome neste andar.');
	}
}

export async function atualizar(id: string, dados: { andar: number; nome: string }): Promise<Resultado> {
	try {
		const usuario = await exigeAdmin();
		const antes = await prisma.sala.findUnique({ where: { id } });
		if (!antes) throw new ErroDeNegocio('Sala não encontrada.');
		if (dados.andar !== antes.andar) await exigeAndarAtivo(dados.andar);
		const valores = { andar: dados.andar, nome: validaNome(dados.nome) };
		await prisma.sala.update({ where: { id }, data: valores });
		await auditar({ entidade: 'sala', entidade_id: id, acao: 'editar', valor_anterior: { andar: antes.andar, nome: antes.nome }, valor_novo: valores, usuario_id: usuario.id });
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro, 'Já existe uma sala com esse nome neste andar.');
	}
}

/** Ativa/desativa. Nunca apaga: chamados continuam ligados à sala. */
export async function alterarStatus(id: string, status: boolean): Promise<Resultado> {
	try {
		const usuario = await exigeAdmin();
		await prisma.sala.update({ where: { id }, data: { status } });
		await auditar({ entidade: 'sala', entidade_id: id, acao: status ? 'ativar' : 'desativar', campo: 'status', valor_anterior: String(!status), valor_novo: String(status), usuario_id: usuario.id });
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro);
	}
}

/**
 * Locais digitados nos chamados antigos (andar + sala em texto) que ainda não
 * viraram sala cadastrada, do mais citado para o menos citado.
 */
export async function sugestoesLegado(): Promise<ISugestaoSala[]> {
	try {
		await exigeAdmin();
		const [grupos, salas] = await Promise.all([
			prisma.ordem.groupBy({ by: ['andar', 'sala'], where: { sala_id: null }, _count: { _all: true } }),
			prisma.sala.findMany({ select: { andar: true, nome: true } }),
		]);
		const cadastradas = new Set(salas.map((s) => chave(s.andar, s.nome)));
		// Agrupa as variações de escrita; o nome sugerido é a variação mais usada.
		const agrupadas = new Map<string, { andar: number; total: number; variacoes: Map<string, number> }>();
		for (const g of grupos) {
			const nome = g.sala.trim().replace(/\s+/g, ' ');
			const k = chave(g.andar, nome);
			if (!nome || k.endsWith('|') || g.andar < ANDAR_MIN || g.andar > ANDAR_MAX || cadastradas.has(k)) continue;
			const grupo = agrupadas.get(k) ?? { andar: g.andar, total: 0, variacoes: new Map<string, number>() };
			grupo.total += g._count._all;
			grupo.variacoes.set(nome, (grupo.variacoes.get(nome) ?? 0) + g._count._all);
			agrupadas.set(k, grupo);
		}
		return [...agrupadas.values()]
			.map((g) => ({
				andar: g.andar,
				nome: [...g.variacoes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
				totalChamados: g.total,
			}))
			.sort((a, b) => b.totalChamados - a.totalChamados || a.andar - b.andar);
	} catch {
		return [];
	}
}

/**
 * Cadastra uma sugestão e liga os chamados antigos daquele andar/sala à sala
 * nova (só preenche `sala_id`; o texto original do chamado não muda). Se o
 * andar ainda não estiver cadastrado, cadastra junto.
 */
export async function cadastrarSugestao(andar: number, nome: string): Promise<Resultado<{ chamadosVinculados: number }>> {
	try {
		const usuario = await exigeAdmin();
		validaAndar(andar);
		const nomeLimpo = validaNome(nome);
		const existe = (await prisma.sala.findMany({ where: { andar }, select: { nome: true } })).some(
			(s) => chave(andar, s.nome) === chave(andar, nomeLimpo),
		);
		if (existe) throw new ErroDeNegocio('Essa sala já está cadastrada.');

		const resultado = await prisma.$transaction(async (tx) => {
			const andarCadastrado = await tx.andar.findUnique({ where: { numero: andar } });
			if (!andarCadastrado) await tx.andar.create({ data: { numero: andar } });
			else if (!andarCadastrado.status) throw new ErroDeNegocio(`O andar ${andar} está desativado. Ative-o para usar.`);
			const sala = await tx.sala.create({ data: { andar, nome: nomeLimpo } });
			// Compara em memória para casar "Copa", "copa " e "COPA".
			const candidatas = await tx.ordem.findMany({ where: { andar, sala_id: null }, select: { id: true, sala: true } });
			const ids = candidatas.filter((o) => chave(andar, o.sala) === chave(andar, nomeLimpo)).map((o) => o.id);
			if (ids.length) await tx.ordem.updateMany({ where: { id: { in: ids } }, data: { sala_id: sala.id } });
			return { sala, vinculados: ids.length };
		});
		await auditar({ entidade: 'sala', entidade_id: resultado.sala.id, acao: 'criar_de_sugestao', valor_novo: { andar, nome: nomeLimpo, chamadosVinculados: resultado.vinculados }, usuario_id: usuario.id });
		return sucesso({ chamadosVinculados: resultado.vinculados });
	} catch (erro) {
		return falha(erro, 'Essa sala já está cadastrada.');
	}
}
