'use server';

import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { requerPermissao } from '@/shared/lib/permissao';
import { auditar } from '@/shared/lib/historico';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';
import { andarPeloNumero, chaveSala, padronizaNomeSala, separaSalas, textoDoLocal } from '@/lib/sala-padrao';
import type { Prisma } from '@prisma/client';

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

/** Nome no padrão (maiúsculas, "201A"); ver lib/sala-padrao.ts. */
function validaNome(nome: string): string {
	const limpo = padronizaNomeSala(nome);
	if (!limpo) throw new ErroDeNegocio('Informe o nome da sala.');
	if (limpo.length > 191) throw new ErroDeNegocio('Nome da sala muito longo.');
	return limpo;
}

/** Chave para comparar salas (ver chaveSala em lib/sala-padrao.ts). */
const chave = chaveSala;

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
			include: { _count: { select: { ordensVinculadas: true } } },
		});
		return salas.map((s) => ({ id: s.id, andar: s.andar, nome: s.nome, status: s.status, totalChamados: s._count.ordensVinculadas }));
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
		const outra = (await prisma.sala.findMany({ where: { andar: valores.andar, id: { not: id } }, select: { nome: true } })).some(
			(s) => chave(valores.andar, s.nome) === chave(valores.andar, valores.nome),
		);
		if (outra) throw new ErroDeNegocio('Já existe uma sala com esse nome neste andar. Para juntar as duas, use "Unir com…".');
		await prisma.$transaction(async (tx) => {
			await tx.sala.update({ where: { id }, data: valores });
			// O texto do local nos chamados acompanha as salas (painel e relatórios usam o texto).
			const mudam = await sincronizaLocal(tx, await ordensDasSalas(tx, [id]));
			await auditar({ entidade: 'sala', entidade_id: id, acao: 'editar', valor_anterior: { andar: antes.andar, nome: antes.nome, chamados: mudam }, valor_novo: valores, usuario_id: usuario.id }, tx);
		});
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
				// Já no padrão: é assim que a sala vai ser cadastrada.
				nome: padronizaNomeSala([...g.variacoes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]),
				totalChamados: g.total,
			}))
			.sort((a, b) => b.totalChamados - a.totalChamados || a.andar - b.andar);
	} catch {
		return [];
	}
}

/**
 * Cadastra uma sugestão e liga os chamados antigos daquele andar/sala à sala
 * nova (só preenche as salas do chamado; o texto original não muda — a
 * padronização cuida dele). Se o texto citar mais de uma sala ("83B e 84"),
 * cadastra cada uma (ou usa a que já existe) e liga os chamados a todas. Se
 * o andar ainda não estiver cadastrado, cadastra junto.
 */
export async function cadastrarSugestao(andar: number, nome: string): Promise<Resultado<{ chamadosVinculados: number }>> {
	try {
		const usuario = await exigeAdmin();
		validaAndar(andar);
		const nomeLimpo = validaNome(nome);
		const partes = separaSalas(nomeLimpo) ?? [nomeLimpo];
		const existentes = await prisma.sala.findMany({ where: { andar }, select: { id: true, nome: true } });
		const jaExiste = (n: string) => existentes.find((s) => chave(andar, s.nome) === chave(andar, n));
		if (partes.every((p) => jaExiste(p)) && partes.length === 1) throw new ErroDeNegocio('Essa sala já está cadastrada.');

		const resultado = await prisma.$transaction(async (tx) => {
			const andarCadastrado = await tx.andar.findUnique({ where: { numero: andar } });
			if (!andarCadastrado) await tx.andar.create({ data: { numero: andar } });
			else if (!andarCadastrado.status) throw new ErroDeNegocio(`O andar ${andar} está desativado. Ative-o para usar.`);
			const salas: { id: string; nome: string }[] = [];
			for (const p of partes) salas.push(jaExiste(p) ?? (await tx.sala.create({ data: { andar, nome: p } })));
			// Compara em memória para casar "Copa", "copa " e "COPA".
			const candidatas = await tx.ordem.findMany({ where: { andar, sala_id: null }, select: { id: true, sala: true } });
			const ids = candidatas.filter((o) => chave(andar, o.sala) === chave(andar, nome)).map((o) => o.id);
			if (ids.length) {
				await tx.ordem.updateMany({ where: { id: { in: ids } }, data: { sala_id: salas[0].id } });
				await tx.ordemSala.createMany({ data: ids.flatMap((ordem_id) => salas.map((s) => ({ ordem_id, sala_id: s.id }))), skipDuplicates: true });
			}
			return { sala: salas[0], vinculados: ids.length };
		});
		await auditar({ entidade: 'sala', entidade_id: resultado.sala.id, acao: 'criar_de_sugestao', valor_novo: { andar, nome: nomeLimpo, salas: partes, chamadosVinculados: resultado.vinculados }, usuario_id: usuario.id });
		return sucesso({ chamadosVinculados: resultado.vinculados });
	} catch (erro) {
		return falha(erro, 'Essa sala já está cadastrada.');
	}
}

// ---------------------------------------------------------------------------
// Padronização e unificação
// ---------------------------------------------------------------------------

type Tx = Prisma.TransactionClient;
type LocalAntigo = { id: string; andar: number; sala: string };

/** Chamados ligados a alguma das salas. */
async function ordensDasSalas(tx: Tx, salaIds: string[]): Promise<string[]> {
	if (salaIds.length === 0) return [];
	const links = await tx.ordemSala.findMany({ where: { sala_id: { in: salaIds } }, select: { ordem_id: true } });
	return [...new Set(links.map((l) => l.ordem_id))];
}

/**
 * Deixa o local dos chamados igual às salas ligadas a eles: sala principal
 * (sala_id), andar e o texto com os nomes ("83B, 84"). Compara no código —
 * o MySQL ignora maiúsculas ("copa" = "COPA"). Devolve o que havia antes nos
 * chamados que mudaram, para a auditoria.
 */
async function sincronizaLocal(tx: Tx, ordemIds: string[]): Promise<LocalAntigo[]> {
	if (ordemIds.length === 0) return [];
	const ordens = await tx.ordem.findMany({
		where: { id: { in: ordemIds } },
		select: { id: true, andar: true, sala: true, sala_id: true, salas: { select: { sala: { select: { id: true, andar: true, nome: true } } } } },
	});
	const antes: LocalAntigo[] = [];
	for (const o of ordens) {
		const local = textoDoLocal(o.salas.map((l) => l.sala), o.sala_id);
		if (!local) continue;
		if (local.andar === o.andar && local.sala === o.sala && local.principalId === o.sala_id) continue;
		await tx.ordem.update({ where: { id: o.id }, data: { andar: local.andar, sala: local.sala, sala_id: local.principalId } });
		antes.push({ id: o.id, andar: o.andar, sala: o.sala });
	}
	return antes;
}

/** Busca (sem diferenciar a escrita) ou cria a sala no andar. */
async function obterOuCriarSala(tx: Tx, andar: number, nome: string) {
	const existentes = await tx.sala.findMany({ where: { andar } });
	const achada = existentes.find((s) => chave(andar, s.nome) === chave(andar, nome));
	if (achada) return { sala: achada, criada: false };
	return { sala: await tx.sala.create({ data: { andar, nome } }), criada: true };
}

export type MotivoPadronizacao = 'varias' | 'nome' | 'andar' | 'repetida' | 'texto';

export interface ISalaProposta {
	id: string;
	andar: number;
	nome: string;
	status: boolean;
	totalChamados: number;
}

export interface IPropostaPadronizacao {
	/** Salas que viram uma só (uma, se for só renomear/mover/separar). */
	salas: ISalaProposta[];
	andar: number;
	/** Nome final; numa proposta "varias", as salas separadas por vírgula. */
	nome: string;
	motivos: MotivoPadronizacao[];
	/** Chamados cujo local (texto) vai mudar. */
	chamadosAtualizados: number;
}

/**
 * Propostas de padronização (ADM): mais de uma sala no nome ("83B e 84" →
 * chamados ligados às duas), nome fora do padrão, andar diferente do que o
 * número indica (se esse andar estiver cadastrado e ativo), salas repetidas
 * no mesmo andar e chamados com o local escrito diferente das salas.
 */
export async function propostaPadronizacao(): Promise<IPropostaPadronizacao[]> {
	try {
		await exigeAdmin();
		const [salas, andares, ordens] = await Promise.all([
			prisma.sala.findMany({ orderBy: [{ andar: 'asc' }, { nome: 'asc' }], include: { _count: { select: { ordensVinculadas: true } } } }),
			prisma.andar.findMany({ where: { status: true }, select: { numero: true } }),
			prisma.ordem.findMany({
				where: { salas: { some: {} } },
				select: { id: true, andar: true, sala: true, sala_id: true, salas: { select: { sala: { select: { id: true, andar: true, nome: true } } } } },
			}),
		]);
		const andaresAtivos = new Set(andares.map((a) => a.numero));
		const andarDe = (nome: string, atual: number) => {
			const provavel = andarPeloNumero(nome);
			return provavel !== null && provavel !== atual && andaresAtivos.has(provavel) ? provavel : atual;
		};
		/** Quantos chamados mudam de texto se estas salas virarem (andar, nome)? */
		const mudariam = (novas: Map<string, { andar: number; nome: string }>) =>
			ordens.filter((o) => {
				if (!o.salas.some((l) => novas.has(l.sala.id))) return false;
				const salasDepois = o.salas.map((l) => ({ ...l.sala, ...novas.get(l.sala.id) }));
				const local = textoDoLocal(salasDepois, o.sala_id);
				return !!local && (local.andar !== o.andar || local.sala !== o.sala);
			}).length;

		const propostas: IPropostaPadronizacao[] = [];
		const grupos = new Map<string, { andar: number; salas: ISalaProposta[]; motivos: Set<MotivoPadronizacao> }>();
		for (const s of salas) {
			const item = { id: s.id, andar: s.andar, nome: s.nome, status: s.status, totalChamados: s._count.ordensVinculadas };
			const partes = separaSalas(s.nome);
			if (partes && partes.length > 1) {
				// Mais de uma sala no nome: vira as salas separadas, no andar da primeira.
				propostas.push({ salas: [item], andar: andarDe(partes[0], s.andar), nome: partes.join(', '), motivos: ['varias'], chamadosAtualizados: item.totalChamados });
				continue;
			}
			const nome = partes?.[0] ?? padronizaNomeSala(s.nome);
			const andar = andarDe(nome, s.andar);
			const k = chave(andar, nome);
			const grupo = grupos.get(k) ?? { andar, salas: [], motivos: new Set<MotivoPadronizacao>() };
			grupo.salas.push(item);
			if (s.nome !== nome) grupo.motivos.add('nome');
			if (s.andar !== andar) grupo.motivos.add('andar');
			grupos.set(k, grupo);
		}
		for (const g of grupos.values()) {
			// Nome final: o padronizado da sala com mais chamados.
			const principal = [...g.salas].sort((a, b) => b.totalChamados - a.totalChamados || a.nome.localeCompare(b.nome))[0];
			const nome = separaSalas(principal.nome)?.[0] ?? padronizaNomeSala(principal.nome);
			if (g.salas.length > 1) g.motivos.add('repetida');
			const chamadosAtualizados = mudariam(new Map(g.salas.map((s) => [s.id, { andar: g.andar, nome }])));
			if (chamadosAtualizados > 0 && g.motivos.size === 0) g.motivos.add('texto');
			if (g.motivos.size === 0) continue;
			propostas.push({ salas: g.salas, andar: g.andar, nome, motivos: [...g.motivos], chamadosAtualizados });
		}
		return propostas.sort((a, b) => a.andar - b.andar || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
	} catch {
		return [];
	}
}

/**
 * Une salas numa só, no andar e com o nome informados (o nome é padronizado).
 * Se já existir outra sala com esse nome nesse andar, ela entra na união. Fica
 * a sala com mais chamados; os chamados das outras passam para ela e as outras
 * são apagadas. O local escrito nos chamados é refeito a partir das salas (o
 * painel e os relatórios agrupam por ele); o anterior fica na auditoria.
 * Serve também para só renomear ou mudar de andar (uma sala).
 */
export async function unificar(dados: { salaIds: string[]; andar: number; nome: string }): Promise<Resultado<{ salasUnidas: number; chamadosAtualizados: number }>> {
	try {
		const usuario = await exigeAdmin();
		const ids = [...new Set(dados.salaIds ?? [])];
		if (ids.length === 0) throw new ErroDeNegocio('Escolha ao menos uma sala.');
		await exigeAndarAtivo(dados.andar);
		const nome = validaNome(dados.nome);
		if ((separaSalas(nome)?.length ?? 1) > 1) throw new ErroDeNegocio('Esse nome tem mais de uma sala. Use "Separar" para ligar os chamados a cada uma.');
		const alvo = chave(dados.andar, nome);

		const resultado = await prisma.$transaction(async (tx) => {
			const contagem = { _count: { select: { ordensVinculadas: true } } } as const;
			const doGrupo = await tx.sala.findMany({ where: { id: { in: ids } }, include: contagem });
			if (doGrupo.length !== ids.length) throw new ErroDeNegocio('Alguma sala escolhida não existe mais. Atualize a página.');
			// Outra sala que já tem esse nome no andar de destino entra na união.
			const noDestino = await tx.sala.findMany({ where: { andar: dados.andar, id: { notIn: ids } }, include: contagem });
			const todas = [...doGrupo, ...noDestino.filter((s) => chave(s.andar, s.nome) === alvo)];
			const fica = [...todas].sort(
				(a, b) => b._count.ordensVinculadas - a._count.ordensVinculadas || Number(b.status) - Number(a.status) || a.criadoEm.getTime() - b.criadoEm.getTime(),
			)[0];
			const saem = todas.filter((s) => s.id !== fica.id);
			const afetadas = await ordensDasSalas(tx, todas.map((s) => s.id));

			if (saem.length) {
				const idsSaem = saem.map((s) => s.id);
				const links = await tx.ordemSala.findMany({ where: { sala_id: { in: idsSaem } }, select: { ordem_id: true } });
				await tx.ordemSala.createMany({ data: links.map((l) => ({ ordem_id: l.ordem_id, sala_id: fica.id })), skipDuplicates: true });
				await tx.ordem.updateMany({ where: { sala_id: { in: idsSaem } }, data: { sala_id: fica.id } });
				await tx.sala.deleteMany({ where: { id: { in: idsSaem } } }); // as ligações antigas saem em cascata
			}
			// Renomeia depois de apagar as outras, para não esbarrar no nome único por andar.
			await tx.sala.update({ where: { id: fica.id }, data: { andar: dados.andar, nome, status: todas.some((s) => s.status) } });
			const mudaram = await sincronizaLocal(tx, afetadas);

			await auditar(
				{
					entidade: 'sala',
					entidade_id: fica.id,
					acao: saem.length ? 'unificar' : 'padronizar',
					valor_anterior: {
						salas: todas.map((s) => ({ id: s.id, andar: s.andar, nome: s.nome, status: s.status, chamados: s._count.ordensVinculadas })),
						chamados: mudaram,
					},
					valor_novo: { andar: dados.andar, nome },
					usuario_id: usuario.id,
				},
				tx,
			);
			return { salasUnidas: saem.length, chamadosAtualizados: mudaram.length };
		});
		return sucesso(resultado);
	} catch (erro) {
		return falha(erro, 'Já existe uma sala com esse nome neste andar.');
	}
}

/**
 * Sala cadastrada com mais de uma sala no nome ("83B e 84"): passa a ser as
 * salas separadas, no andar informado (cada uma é cadastrada, ou reaproveitada
 * se já existir), e os chamados dela ficam ligados a todas. A sala antiga é
 * apagada; o local anterior dos chamados fica na auditoria.
 */
export async function separar(dados: { salaId: string; andar: number; nomes: string[] }): Promise<Resultado<{ salasCriadas: number; chamadosAtualizados: number }>> {
	try {
		const usuario = await exigeAdmin();
		await exigeAndarAtivo(dados.andar);
		const nomes = [...new Map(dados.nomes.flatMap((n) => separaSalas(n) ?? [n]).map((n) => validaNome(n)).map((n) => [chave(dados.andar, n), n])).values()];
		if (nomes.length === 0) throw new ErroDeNegocio('Informe as salas.');
		if (nomes.length > 10) throw new ErroDeNegocio('No máximo 10 salas por chamado.');

		const resultado = await prisma.$transaction(async (tx) => {
			const original = await tx.sala.findUnique({ where: { id: dados.salaId } });
			if (!original) throw new ErroDeNegocio('Sala não encontrada. Atualize a página.');
			const afetadas = await ordensDasSalas(tx, [original.id]);
			const salas: { id: string; nome: string }[] = [];
			let criadas = 0;
			for (const n of nomes) {
				// A própria sala antiga pode ser uma das partes (ex.: só mudou a escrita).
				if (original.andar === dados.andar && chave(original.andar, original.nome) === chave(dados.andar, n)) {
					salas.push(await tx.sala.update({ where: { id: original.id }, data: { nome: n } }));
					continue;
				}
				const r = await obterOuCriarSala(tx, dados.andar, n);
				if (r.criada) criadas++;
				salas.push(r.sala);
			}
			await tx.ordemSala.createMany({ data: afetadas.flatMap((ordem_id) => salas.map((s) => ({ ordem_id, sala_id: s.id }))), skipDuplicates: true });
			await tx.ordem.updateMany({ where: { sala_id: original.id }, data: { sala_id: salas[0].id } });
			if (!salas.some((s) => s.id === original.id)) await tx.sala.delete({ where: { id: original.id } });
			const mudaram = await sincronizaLocal(tx, afetadas);
			await auditar(
				{
					entidade: 'sala',
					entidade_id: original.id,
					acao: 'separar',
					valor_anterior: { sala: { id: original.id, andar: original.andar, nome: original.nome }, chamados: mudaram },
					valor_novo: { andar: dados.andar, salas: salas.map((s) => ({ id: s.id, nome: s.nome })) },
					usuario_id: usuario.id,
				},
				tx,
			);
			return { salasCriadas: criadas, chamadosAtualizados: mudaram.length };
		});
		return sucesso(resultado);
	} catch (erro) {
		return falha(erro, 'Já existe uma sala com esse nome neste andar.');
	}
}
